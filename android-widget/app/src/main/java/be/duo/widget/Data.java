package be.duo.widget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/** Lecture de data.json (jamais d'écriture) et résumé affiché par le widget. */
final class Data {
    final List<String> todo = new ArrayList<>();
    long iOwe, owesMe; // en centimes
    String other = "";

    static File file(Context c) {
        return new File(c.getFilesDir(), "data.json");
    }

    static JSONObject cached(Context c) {
        try {
            return new JSONObject(new String(Files.readAllBytes(file(c).toPath()), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    /** Télécharge les données si elles ont changé (une réponse 304 ne compte pas dans la limite GitHub). */
    static synchronized void download(Context c, Config cfg) throws Exception {
        SharedPreferences p = Config.prefs(c);
        HttpURLConnection h = (HttpURLConnection) new URL("https://api.github.com/repos/" + cfg.repo + "/contents/" + cfg.path).openConnection();
        try {
            h.setConnectTimeout(4000);
            h.setReadTimeout(4000);
            h.setUseCaches(false);
            h.setInstanceFollowRedirects(false); // le jeton ne part que vers api.github.com
            h.setRequestProperty("Authorization", "Bearer " + cfg.token);
            h.setRequestProperty("Accept", "application/vnd.github.raw+json");
            h.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            h.setRequestProperty("User-Agent", "duo-widget");
            String etag = p.getString("etag", null);
            if (etag != null && file(c).exists()) h.setRequestProperty("If-None-Match", etag);
            int st;
            try {
                st = h.getResponseCode();
            } catch (IOException e) {
                throw new Exception("Pas de connexion");
            }
            if (st == 401) throw new Exception("Accès expiré : reconnecte depuis Duo");
            if (st == 404) throw new Exception("Données introuvables");
            if (st != 200 && st != 304) throw new Exception("GitHub a répondu " + st);
            if (st == 200) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = h.getInputStream()) {
                    byte[] buf = new byte[16384];
                    for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                }
                new JSONObject(out.toString("UTF-8")); // on vérifie que le fichier est lisible avant de le garder
                File tmp = new File(c.getFilesDir(), "data.tmp");
                Files.write(tmp.toPath(), out.toByteArray());
                if (!tmp.renameTo(file(c))) throw new Exception("Enregistrement impossible");
                p.edit().putString("etag", h.getHeaderField("ETag")).commit();
            }
            p.edit().putLong("at", System.currentTimeMillis()).remove("err").commit();
        } finally {
            h.disconnect();
        }
    }

    /** Actualise sans jamais échouer : en cas d'erreur, le widget garde la dernière version connue. */
    static void refresh(Context c) {
        Config cfg = Config.load(c);
        if (cfg != null) {
            try {
                download(c, cfg);
            } catch (Exception e) {
                Config.prefs(c).edit().putString("err", e.getMessage() == null ? "Erreur" : e.getMessage()).commit();
            }
        }
        DuoWidget.renderAll(c);
    }

    static String name(JSONObject data, String who) {
        JSONObject meta = data.optJSONObject("meta");
        JSONObject names = meta == null ? null : meta.optJSONObject("names");
        String n = names == null ? "" : names.optString(who, "");
        return n.isEmpty() ? (who.equals("a") ? "Personne 1" : "Personne 2") : n;
    }

    private static List<JSONObject> live(JSONObject data, String col) {
        List<JSONObject> out = new ArrayList<>();
        JSONObject o = data.optJSONObject(col);
        if (o == null) return out;
        for (Iterator<String> it = o.keys(); it.hasNext(); ) {
            JSONObject r = o.optJSONObject(it.next());
            if (r != null && !r.optBoolean("deleted")) out.add(r);
        }
        return out;
    }

    static Data summary(JSONObject data, String me) {
        Data d = new Data();
        d.other = name(data, me.equals("a") ? "b" : "a");
        List<JSONObject> items = live(data, "items");
        Collections.sort(items, (x, y) -> Long.compare(y.optLong("createdAt"), x.optLong("createdAt")));
        for (JSONObject i : items) {
            if (i.optBoolean("done")) continue;
            int q = i.optInt("qty", 1);
            d.todo.add("• " + i.optString("name") + (q > 1 ? " ×" + q : ""));
        }
        for (JSONObject x : live(data, "expenses")) {
            String split = x.optString("split");
            boolean settled = !x.isNull("settled") && !x.optString("settled").isEmpty();
            if (split.equals("settle") || settled) continue;
            long a = x.optLong("amount");
            if (split.equals("half")) a = Math.round(a / 2.0); // très anciennes dépenses partagées
            if (x.optString("payer").equals(me)) d.owesMe += a; // payer = à qui on doit
            else d.iOwe += a;
        }
        return d;
    }

    static String money(long cents) {
        return NumberFormat.getCurrencyInstance(new Locale("fr", "BE")).format(cents / 100.0);
    }
}
