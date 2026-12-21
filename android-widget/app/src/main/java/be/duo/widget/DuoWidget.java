package be.duo.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class DuoWidget extends AppWidgetProvider {
    static final String REFRESH = "be.duo.widget.REFRESH";
    static final String APP = "https://jbobel95.github.io/duo/";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    @Override
    public void onReceive(Context c, Intent i) {
        if (REFRESH.equals(i.getAction())) refreshNow(c);
        else super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        renderAll(c);
        RefreshJob.schedule(c);
        refreshNow(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        render(c, m, id);
    }

    @Override
    public void onDisabled(Context c) {
        RefreshJob.cancel(c);
    }

    private void refreshNow(Context c) {
        Context app = c.getApplicationContext();
        PendingResult r = goAsync();
        new Thread(() -> {
            try {
                Data.refresh(app);
            } finally {
                r.finish();
            }
        }).start();
    }

    static void renderAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, DuoWidget.class))) render(c, m, id);
    }

    private static void render(Context c, AppWidgetManager m, int id) {
        Bundle o = m.getAppWidgetOptions(id);
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0); // hauteur en mode portrait
        m.updateAppWidget(id, build(c, w > 0 ? w : 250, h > 0 ? h : 110));
    }

    /** Vue adaptée à la place disponible (en dp). Sert aussi à l'aperçu dans l'app. */
    static RemoteViews build(Context c, int w, int h) {
        Config cfg = Config.load(c);
        JSONObject data = cfg == null ? null : Data.cached(c);
        SharedPreferences p = Config.prefs(c);
        String err = p.getString("err", null);
        if (data == null) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_message);
            v.setTextViewText(R.id.message, cfg == null ? "Touche ici pour connecter Duo." : err != null ? err : "Chargement…");
            v.setOnClickPendingIntent(android.R.id.background,
                    PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class), FLAGS));
            return v;
        }
        Data d = Data.summary(data, cfg.me);
        boolean small = w < 230, large = !small && h >= 230;
        RemoteViews v = new RemoteViews(c.getPackageName(),
                small ? R.layout.widget_small : large ? R.layout.widget_large : R.layout.widget_medium);

        int n = d.todo.size();
        v.setTextViewText(R.id.count, n == 0 ? "Tout est pris ✓" : n + (n > 1 ? " articles" : " article"));
        // Place restante pour les articles : une ligne fait 18 dp
        int room = Math.max(0, (h - (small ? 122 : large ? 186 : 92)) / 18);
        boolean more = n > room;
        int shown = more ? Math.max(0, room - 1) : n;
        v.removeAllViews(R.id.rows);
        for (int i = 0; i < shown; i++) v.addView(R.id.rows, row(c, d.todo.get(i)));
        if (more && room > 0) v.addView(R.id.rows, row(c, "+ " + (n - shown) + (n - shown > 1 ? " autres" : " autre")));

        PendingIntent depenses = open(c, "#depenses", 3);
        v.setOnClickPendingIntent(android.R.id.background, open(c, "#courses", 2));
        v.setOnClickPendingIntent(R.id.refresh,
                PendingIntent.getBroadcast(c, 4, new Intent(c, DuoWidget.class).setAction(REFRESH), FLAGS));
        if (small) {
            v.setTextViewText(R.id.debt, d.iOwe > 0 ? "Tu dois " + Data.money(d.iOwe) + " à " + d.other
                    : d.owesMe > 0 ? d.other + " te doit " + Data.money(d.owesMe) : "Comptes à zéro ✓");
            v.setOnClickPendingIntent(R.id.debt, depenses);
        } else {
            v.setTextViewText(R.id.label_owe, "Tu dois à " + d.other);
            v.setTextViewText(R.id.amount_owe, Data.money(d.iOwe));
            v.setTextViewText(R.id.label_due, d.other + " te doit");
            v.setTextViewText(R.id.amount_due, Data.money(d.owesMe));
            v.setOnClickPendingIntent(R.id.right, depenses);
            long at = p.getLong("at", 0);
            v.setTextViewText(R.id.status, err != null ? "⚠ " + err : at == 0 ? ""
                    : "à jour à " + new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(at)));
        }
        return v;
    }

    private static RemoteViews row(Context c, String s) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget_row);
        r.setTextViewText(R.id.row, s);
        return r;
    }

    /** Ouvre l'app Duo installée par Chrome si elle existe, sinon le navigateur. */
    private static PendingIntent open(Context c, String hash, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(APP + hash))
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        for (ResolveInfo r : c.getPackageManager().queryIntentActivities(i, 0)) {
            if (r.activityInfo.packageName.startsWith("org.chromium.webapk.")) {
                i.setPackage(r.activityInfo.packageName);
                break;
            }
        }
        return PendingIntent.getActivity(c, code, i, FLAGS);
    }
}
