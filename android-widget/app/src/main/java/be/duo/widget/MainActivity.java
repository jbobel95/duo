package be.duo.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * Écran unique. La connexion se fait depuis Duo (Réglages → « Connecter le widget »), qui ouvre
 * duowidget://connect?c=DUO-…&me=b : rien à copier. Ensuite, un bouton pose le widget.
 */
public class MainActivity extends Activity {
    static volatile boolean visible;
    private LinearLayout box;
    private boolean atHome;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView s = new ScrollView(this);
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(24), dp(40), dp(24), dp(32));
        s.addView(box);
        setContentView(s);
        if (getIntent().getBooleanExtra("demo", false)) {
            try {
                java.nio.file.Files.write(Data.file(this).toPath(), (getIntent().getBooleanExtra("bcp", false) ? "{\"meta\": {\"names\": {\"a\": \"Jakub\", \"b\": \"Pauline\"}, \"widgetText\": {\"b\": \"Bonne journ\\u00e9e \\ud83d\\udc9c\", \"a\": \"PAS MOI\"}, \"widget\": {\"b\": \"coucher\", \"a\": \"rose\"}}, \"expenses\": {\"x\": {\"amount\": 193641, \"payer\": \"a\", \"split\": \"full\"}}, \"dates\": {\"couple\": {\"id\": \"couple\", \"date\": \"2026-05-29\"}, \"n\": {\"id\": \"n\", \"title\": \"No\\u00ebl\", \"emoji\": \"\\ud83c\\udf84\", \"date\": \"2023-12-25\", \"yearly\": true}, \"v\": {\"id\": \"v\", \"title\": \"D\\u00e9part en vacances\", \"emoji\": \"\\u2708\\ufe0f\", \"date\": \"2026-12-22\"}, \"p\": {\"id\": \"p\", \"title\": \"PASSE\", \"emoji\": \"\\ud83d\\udc80\", \"date\": \"2026-12-12\"}}, \"pokes\": {\"x\": {\"who\": \"a\", \"type\": \"coeur\", \"wk\": \"2026-12-21\", \"wn\": 5}, \"y\": {\"who\": \"b\", \"type\": \"coeur\", \"wk\": \"2026-12-21\", \"wn\": 3}, \"o\": {\"who\": \"b\", \"type\": \"coeur\", \"wk\": \"2020-01-06\", \"wn\": 50}}, \"answers\": {\"JOUR|b\": {\"q\": \"Quel est ton tout premier souvenir de nous deux ?\", \"text\": \"x\"}, \"JOUR|a\": {\"q\": \"Quel est ton tout premier souvenir de nous deux ?\", \"text\": \"SECRET\"}}}" : "{\"dates\": {\"couple\": {\"date\": \"2023-08-14\"}}, \"meta\": {\"names\": {\"a\": \"Jakub\", \"b\": \"Pauline\"}, \"widget\": {\"b\": \"foret\", \"a\": \"rose\"}}, \"expenses\": {\"x\": {\"amount\": 2450, \"payer\": \"a\", \"split\": \"full\"}, \"y\": {\"amount\": 9000, \"payer\": \"b\", \"split\": \"full\"}, \"z\": {\"amount\": 5000, \"payer\": \"b\", \"split\": \"full\", \"settled\": \"q\"}}, \"items\": {\"c0\": {\"name\": \"Lait\", \"list\": \"c\", \"qty\": 1, \"done\": false, \"createdAt\": 1797882146301}, \"c1\": {\"name\": \"Avocats\", \"list\": \"c\", \"qty\": 2, \"done\": false, \"createdAt\": 1797882146300}, \"c2\": {\"name\": \"Caf\\u00e9\", \"list\": \"c\", \"qty\": 1, \"done\": false, \"createdAt\": 1797882146299}, \"c3\": {\"name\": \"Pain\", \"list\": \"c\", \"qty\": 2, \"done\": false, \"createdAt\": 1797882146298}, \"c4\": {\"name\": \"Fromage r\\u00e2p\\u00e9\", \"list\": \"c\", \"qty\": 1, \"done\": false, \"createdAt\": 1797882146297}, \"c5\": {\"name\": \"Papier toilette tr\\u00e8s tr\\u00e8s long nom\", \"list\": \"c\", \"qty\": 2, \"done\": false, \"createdAt\": 1797882146296}}, \"tasks\": {\"todo0\": {\"name\": \"Appeler le plombier\", \"list\": \"todo\", \"qty\": 1, \"done\": false, \"createdAt\": 1797882146301}, \"todo1\": {\"name\": \"R\\u00e9server le resto\", \"list\": \"todo\", \"qty\": 2, \"done\": false, \"createdAt\": 1797882146300}}, \"answers\": {\"JOUR|a\": {\"q\": \"Quel est ton tout premier souvenir de nous deux ?\", \"text\": \"SECRET\"}}}").replace("foret", getIntent().hasExtra("theme") ? getIntent().getStringExtra("theme") : "foret").replace("coucher", getIntent().hasExtra("theme") ? getIntent().getStringExtra("theme") : "coucher").replace("\"names\"", getIntent().hasExtra("off") ? "\"widgetShow\": {\"a\": {\"listes\": false}, \"b\": {\"" + getIntent().getStringExtra("off").replace(",", "\": false, \"") + "\": false}}, \"names\"" : "\"names\"").replace("JOUR", new java.text.SimpleDateFormat("yyyy-MM-dd").format(new java.util.Date())).getBytes("UTF-8"));
                new Config("x/y", "faux", "data.json", "b").save(this);
                if (Config.load(this) == null) throw new Exception("coffre illisible");
                Config.prefs(this).edit().putLong("at", System.currentTimeMillis()).commit();
            } catch (Exception e) { throw new RuntimeException(e); }
            home();
            atHome = getIntent().getBooleanExtra("simple", false);
            if (!atHome) for (int[] z : new int[][]{{150, 225}, {125, 175}, {320, 330}}) {
                FrameLayout f = new FrameLayout(this);
                f.addView(DuoWidget.build(this, z[0], z[1]).apply(getApplicationContext(), f));
                LinearLayout.LayoutParams q = new LinearLayout.LayoutParams(dp(z[0]), dp(z[1]));
                q.topMargin = dp(12);
                box.addView(f, 1, q);
            }
            return;
        }
        if (b != null || !connect(getIntent())) show();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        connect(i);
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        if (atHome) home(); // au retour des paramètres d'autorisation
    }

    @Override
    protected void onPause() {
        visible = false;
        super.onPause();
    }

    private void show() {
        if (Config.load(this) == null) welcome(null);
        else home();
    }

    /** Traite le lien envoyé par Duo. */
    private boolean connect(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"duowidget".equals(u.getScheme())) return false;
        String code = u.getQueryParameter("c"), me = u.getQueryParameter("me");
        atHome = false;
        i.setData(null); // ne pas garder l'accès dans l'historique des tâches
        box.removeAllViews();
        text("Connexion…", 28);
        new Thread(() -> {
            try {
                Config cfg = Config.decode(code);
                Config.prefs(this).edit().remove("etag").commit();
                Data.download(this, cfg);
                JSONObject data = Data.cached(this);
                if (data == null) throw new Exception("Données illisibles");
                cfg.me = "b".equals(me) ? "b" : "a";
                cfg.save(this);
                DuoWidget.renderAll(this);
                runOnUiThread(this::home);
            } catch (Exception e) {
                runOnUiThread(() -> welcome(e.getMessage()));
            }
        }).start();
        return true;
    }

    private void welcome(String error) {
        atHome = false;
        box.removeAllViews();
        text("Encore une étape", 28);
        if (error != null) text("⚠ " + error, 16);
        text("Dans Duo, ouvre les Réglages, puis touche « 2. Connecter ».", 18);
        button("Ouvrir Duo", v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(DuoWidget.APP + "#reglages"))));
    }

    private void home() {
        atHome = true;
        box.removeAllViews();
        text("C'est connecté ✓", 28);
        if (Updater.waiting(this)) button("⬆ Mettre à jour le widget", v -> update());
        FrameLayout f = new FrameLayout(this);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(170));
        p.setMargins(0, dp(16), 0, dp(20));
        f.addView(DuoWidget.build(this, 320, 170).apply(getApplicationContext(), f));
        box.addView(f, p);
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (m.isRequestPinAppWidgetSupported()) {
            button("Ajouter à l'écran d'accueil", v -> m.requestPinAppWidget(new ComponentName(this, DuoWidget.class), null, null));
        } else {
            text("Appui long sur l'écran d'accueil → Widgets → Duo Widget.", 16);
        }
        text("Pour changer sa taille : appui long sur le widget.", 15);
        if (Updater.allowed(this)) text("Mises à jour automatiques activées ✓", 15);
        else {
            text("Dernière étape : pour ne plus jamais réinstaller le widget, touche ce bouton puis active « Autoriser cette source ».", 16);
            button("Autoriser les mises à jour", v -> allow());
        }
    }

    private void allow() {
        startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
    }

    private void update() {
        if (!Updater.allowed(this)) {
            allow();
            return;
        }
        box.removeAllViews();
        atHome = false;
        text("Mise à jour…", 28);
        new Thread(() -> {
            try {
                Updater.install(this, Updater.latest());
                runOnUiThread(() -> atHome = true); // si on annule la demande d'Android, on revient à l'accueil
            } catch (Exception e) {
                runOnUiThread(() -> {
                    home();
                    text("⚠ Mise à jour impossible : réessaie plus tard.", 16);
                });
            }
        }).start();
    }

    private void text(String s, int size) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(0xFF17152B);
        t.setPadding(0, dp(6), 0, dp(10));
        box.addView(t);
    }

    private void button(String s, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(0xFFFFFFFF);
        b.setBackgroundResource(R.drawable.button);
        b.setOnClickListener(l);
        box.addView(b, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56)));
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
