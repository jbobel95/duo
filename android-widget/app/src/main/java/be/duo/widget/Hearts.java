package be.duo.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.UUID;

/**
 * Le bouton cœur du widget. Seule écriture faite par le widget dans data.json.
 * Le widget a son propre compteur (« b|coeur|w… »), que Duo additionne à ceux des téléphones.
 * On enregistre un total à atteindre, pas « +1 » : renvoyer après une coupure ne compte jamais deux fois.
 */
final class Hearts {
    static final String API = "https://api.github.com/repos/";
    private static final long PAUSE = 1500; // regroupe les touches rapprochées en un seul envoi
    private static final int MAX = 99;

    private Hearts() {}

    private static String dev(Context c) {
        SharedPreferences p = Config.prefs(c);
        String d = p.getString("dev", null);
        if (d == null) {
            d = "w" + UUID.randomUUID().toString().substring(0, 8);
            p.edit().putString("dev", d).commit();
        }
        return d;
    }

    /** Cœurs touchés mais pas encore arrivés. */
    static int pending(Context c, String me) {
        SharedPreferences p = Config.prefs(c);
        return p.getInt("coeurs_" + me, 0) - p.getInt("coeursOk_" + me, 0);
    }

    /** Vrai juste après un envoi réussi : le bouton affiche ✓. */
    static boolean justSent(Context c) {
        return Math.abs(System.currentTimeMillis() - Config.prefs(c).getLong("coeurAt", 0)) < 2500;
    }

    static synchronized void tap(Context c) {
        Config cfg = Config.load(c);
        if (cfg == null) return;
        SharedPreferences p = Config.prefs(c);
        if (pending(c, cfg.me) < MAX) {
            p.edit().putInt("coeurs_" + cfg.me, p.getInt("coeurs_" + cfg.me, 0) + 1)
                    .putLong("tapAt", System.currentTimeMillis()).remove("coeurAt").commit();
        }
        DuoWidget.renderAll(c);
        RefreshJob.hearts(c);
    }

    /** Envoie tout ce qui attend. Renvoie faux s'il faut réessayer plus tard. */
    static boolean flush(Context c) {
        try {
            Config cfg = Config.load(c);
            while (cfg != null && pending(c, cfg.me) > 0) {
                long wait = PAUSE - Math.abs(System.currentTimeMillis() - Config.prefs(c).getLong("tapAt", 0));
                if (wait > 0) {
                    Thread.sleep(wait);
                    continue;
                }
                send(c, cfg);
                DuoWidget.renderAll(c);
            }
            if (justSent(c)) {
                Thread.sleep(2600);
                DuoWidget.renderAll(c); // le ✓ redevient un cœur
            }
            return true;
        } catch (Exception e) {
            DuoWidget.renderAll(c);
            return false;
        }
    }

    private static void send(Context c, Config cfg) throws Exception {
        SharedPreferences p = Config.prefs(c);
        String url = API + cfg.repo + "/contents/" + cfg.path, id = cfg.me + "|coeur|" + dev(c);
        for (int attempt = 0; attempt < 4; attempt++) {
            JSONObject file = new JSONObject(call(url, cfg.token, null));
            JSONObject data = new JSONObject(new String(Base64.decode(file.getString("content"), Base64.DEFAULT), StandardCharsets.UTF_8));
            if (!data.has("meta") || !data.has("items")) throw new Exception("Données inattendues"); // on n'écrit jamais sur un fichier douteux
            JSONObject pokes = data.optJSONObject("pokes");
            if (pokes == null) data.put("pokes", pokes = new JSONObject());
            JSONObject r = pokes.optJSONObject(id);
            if (r == null) r = new JSONObject();
            int there = r.optInt("total", 0), ok = p.getInt("coeursOk_" + cfg.me, 0), wanted = p.getInt("coeurs_" + cfg.me, 0);
            int total = there < ok ? there + wanted - ok : wanted; // compteur remis à zéro ailleurs : on ajoute seulement le nouveau
            if (total > there) {
                long now = System.currentTimeMillis();
                String wk = LocalDate.now().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString();
                int week = wk.equals(r.optString("wk")) ? r.optInt("wn", 0) : 0;
                r.put("id", id).put("who", cfg.me).put("type", "coeur").put("dev", dev(c))
                        .put("total", total).put("wk", wk).put("wn", week + total - there)
                        .put("updatedAt", Math.max(now, r.optLong("updatedAt") + 1)).put("eb", cfg.me);
                if (!r.has("createdAt")) r.put("createdAt", now);
                r.remove("deleted");
                pokes.put(id, r);
                String json = data.toString(1);
                JSONObject body = new JSONObject()
                        .put("message", "Duo : mise à jour (" + Data.name(data, cfg.me) + ") [notif]")
                        .put("content", Base64.encodeToString(json.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP))
                        .put("sha", file.getString("sha"));
                if (call(url, cfg.token, body.toString()) == null) continue; // quelqu'un a écrit entre-temps : on relit
                synchronized (Data.class) {
                    File tmp = new File(c.getFilesDir(), "coeur.tmp");
                    Files.write(tmp.toPath(), json.getBytes(StandardCharsets.UTF_8));
                    if (tmp.renameTo(Data.file(c))) p.edit().remove("etag").commit();
                }
            }
            synchronized (Hearts.class) { // une touche a pu arriver pendant l'envoi : elle reste à envoyer
                int more = p.getInt("coeurs_" + cfg.me, 0) - wanted;
                p.edit().putInt("coeursOk_" + cfg.me, total).putInt("coeurs_" + cfg.me, total + more)
                        .putLong("coeurAt", System.currentTimeMillis()).commit();
            }
            return;
        }
        throw new Exception("Envoi impossible pour l'instant");
    }

    /** GET si body est nul, sinon PUT. Renvoie null en cas de conflit. Le jeton ne part que vers GitHub. */
    private static String call(String url, String token, String body) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(6000);
            h.setReadTimeout(10000);
            h.setUseCaches(false);
            h.setInstanceFollowRedirects(false);
            h.setRequestProperty("Authorization", "Bearer " + token);
            h.setRequestProperty("Accept", "application/vnd.github+json");
            h.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            h.setRequestProperty("User-Agent", "duo-widget");
            if (body != null) {
                byte[] b = body.getBytes(StandardCharsets.UTF_8);
                h.setRequestMethod("PUT");
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json");
                h.setFixedLengthStreamingMode(b.length);
                try (OutputStream out = h.getOutputStream()) {
                    out.write(b);
                }
            }
            int st = h.getResponseCode();
            if (body != null && (st == 409 || st == 422)) return null;
            if (st != 200 && st != 201) throw new Exception("GitHub a répondu " + st);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) {
                byte[] buf = new byte[16384];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            }
            return out.toString("UTF-8");
        } finally {
            h.disconnect();
        }
    }
}
