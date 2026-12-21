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
