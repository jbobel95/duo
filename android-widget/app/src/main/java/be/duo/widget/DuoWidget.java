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
import android.view.View;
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

        v.setTextViewText(R.id.quiz, small ? d.quizShort : d.quiz);
        // Place restante pour les listes : une ligne fait 18 dp
        int n = d.lists.size(), room = Math.max(0, (h - (small ? 97 : large ? 200 : 80)) / 18), shown = d.plan(room);
        v.removeAllViews(R.id.rows);
        for (Data.Liste l : d.lists.subList(0, shown)) {
            RemoteViews head = row(c, R.layout.widget_list, l.title + "  " + l.items.size());
            head.setOnClickPendingIntent(R.id.row, open(c, l.link, 5));
            v.addView(R.id.rows, head);
            for (int k = 0; k < l.take; k++) v.addView(R.id.rows, row(c, R.layout.widget_row, l.items.get(k)));
        }
        if (n == 0) v.addView(R.id.rows, row(c, R.layout.widget_list, "Listes vides ✓"));
        else if (n > shown && room > 0) v.addView(R.id.rows, row(c, R.layout.widget_row, "+ " + (n - shown) + (n - shown > 1 ? " autres listes" : " autre liste")));

        PendingIntent depenses = open(c, "#depenses", 3);
        v.setOnClickPendingIntent(android.R.id.background, open(c, "#nous", 2));
        v.setOnClickPendingIntent(R.id.refresh,
                PendingIntent.getBroadcast(c, 4, new Intent(c, DuoWidget.class).setAction(REFRESH), FLAGS));
        // Ce qu'on doit me rembourser d'abord ; ce que je dois seulement s'il y a quelque chose
        boolean due = d.owesMe > 0 || d.iOwe == 0;
        String dueLabel = d.owesMe > 0 ? d.other + " te doit" : "Comptes à zéro ✓", oweLabel = "Tu dois à " + d.other;
        if (small) {
            v.setTextViewText(R.id.label_due, due ? dueLabel : oweLabel);
            v.setTextViewText(R.id.amount_due, Data.money(due ? d.owesMe : d.iOwe));
            v.setOnClickPendingIntent(R.id.right, depenses);
        } else {
            boolean owe = d.iOwe > 0 && (!due || large || h >= 150); // deux montants seulement si la hauteur suffit
            v.setViewVisibility(R.id.box_due, due ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.box_owe, owe ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.label_due, dueLabel);
            v.setTextViewText(R.id.amount_due, Data.money(d.owesMe));
            v.setTextViewText(R.id.label_owe, oweLabel);
            v.setTextViewText(R.id.amount_owe, Data.money(d.iOwe));
            v.setOnClickPendingIntent(R.id.right, depenses);
            if (large) {
                v.setTextViewText(R.id.quiz_sub, d.quizSub);
                v.setTextViewText(R.id.count, n == 0 ? "" : n > 1 ? n + " listes en cours" : "1 liste en cours");
            }
            long at = p.getLong("at", 0);
            v.setTextViewText(R.id.status, err != null ? "⚠ " + err : at == 0 ? ""
                    : "à jour à " + new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(at)));
        }
        return v;
    }

    private static RemoteViews row(Context c, int layout, String s) {
        RemoteViews r = new RemoteViews(c.getPackageName(), layout);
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
