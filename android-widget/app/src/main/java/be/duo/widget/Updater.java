package be.duo.widget;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Le widget se met à jour tout seul depuis les « Releases » publiques de Duo (aucun jeton envoyé).
 * Android n'accepte la nouvelle version que si elle est signée avec la même clé.
 * Sans autorisation, ou avant Android 12, le widget affiche « Mise à jour : touche ici ».
 */
final class Updater {
    static final String RELEASES = "https://github.com/jbobel95/duo/releases/";
    private static final long EVERY = 3 * 3600 * 1000L, RETRY = 24 * 3600 * 1000L;
    private static final int MAX = 30 * 1024 * 1024;

    private Updater() {}

    static int current(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
        } catch (PackageManager.NameNotFoundException e) {
            return Integer.MAX_VALUE;
        }
    }

    static boolean allowed(Context c) {
        return c.getPackageManager().canRequestPackageInstalls();
    }

    /** Une version plus récente existe et attend un geste. */
    static boolean waiting(Context c) {
        return Config.prefs(c).getInt("latest", 0) > current(c);
    }

    /** En arrière-plan : vérifie toutes les 3 heures et installe sans rien demander quand Android le permet. */
    static synchronized void auto(Context c) {
        SharedPreferences p = Config.prefs(c);
        long now = System.currentTimeMillis();
        if (Math.abs(now - p.getLong("updateAt", 0)) < EVERY) return;
        p.edit().putLong("updateAt", now).commit();
        try {
            int n = latest();
            p.edit().putInt("latest", n).commit();
            if (n <= current(c)) return;
            DuoWidget.renderAll(c);
            boolean refused = p.getInt("refused", 0) == n && Math.abs(now - p.getLong("refusedAt", 0)) < RETRY;
            if (Build.VERSION.SDK_INT >= 31 && allowed(c) && !refused) install(c, n);
        } catch (Exception e) {
            // pas de réseau ou téléchargement coupé : on réessaiera
        }
    }

    /** Numéro de la dernière version : « releases/latest » redirige vers « …/tag/widget-12 ». */
    static int latest() throws Exception {
        HttpURLConnection h = open(RELEASES + "latest");
        try {
            h.setInstanceFollowRedirects(false);
            String to = h.getHeaderField("Location");
            int at = to == null ? -1 : to.lastIndexOf("/widget-");
            if (at < 0) throw new Exception("Version introuvable");
            return Integer.parseInt(to.substring(at + 8));
        } finally {
            h.disconnect();
        }
    }

    static void install(Context c, int n) throws Exception {
        byte[] apk = download(RELEASES + "download/widget-" + n + "/duo-widget.apk");
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo s : pi.getMySessions()) pi.abandonSession(s.getSessionId());
        PackageInstaller.SessionParams o = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        o.setAppPackageName(c.getPackageName());
        o.setSize(apk.length);
        if (Build.VERSION.SDK_INT >= 31) o.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        try (PackageInstaller.Session s = pi.openSession(pi.createSession(o))) {
            try (OutputStream out = s.openWrite("duo-widget", 0, apk.length)) {
                out.write(apk);
                s.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, 6, new Intent(c, Status.class).putExtra("n", n), flags).getIntentSender());
        }
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(8000);
        h.setReadTimeout(15000);
        h.setUseCaches(false);
        h.setRequestProperty("User-Agent", "duo-widget");
        return h;
    }

    private static byte[] download(String url) throws Exception {
        HttpURLConnection h = open(url);
        try {
            if (h.getResponseCode() != 200) throw new Exception("Téléchargement impossible");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX) throw new Exception("Fichier trop gros");
                }
            }
            return out.toByteArray();
        } finally {
            h.disconnect();
        }
    }

    /** Réponse d'Android à l'installation. Non exporté : seul le système peut l'appeler. */
    public static final class Status extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_SUCCESS) return;
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION && MainActivity.visible) {
                Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            }
            // Android veut un geste : on n'insiste pas, le widget le signale
            Config.prefs(c).edit().putInt("refused", i.getIntExtra("n", 0)).putLong("refusedAt", System.currentTimeMillis()).commit();
            DuoWidget.renderAll(c);
        }
    }
}
