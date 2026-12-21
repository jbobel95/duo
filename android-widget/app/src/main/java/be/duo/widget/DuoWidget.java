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
    static final String REFRESH = "be.duo.widget.REFRESH", HEART = "be.duo.widget.HEART";
    static final String APP = "https://jbobel95.github.io/duo/";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    @Override
    public void onReceive(Context c, Intent i) {
        if (REFRESH.equals(i.getAction())) refreshNow(c);
        else if (HEART.equals(i.getAction())) Hearts.tap(c.getApplicationContext());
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
        boolean small = w < 230, large = !small && h >= 250, us = !d.together.isEmpty(), quiz = !d.quiz.isEmpty();
        RemoteViews v = new RemoteViews(c.getPackageName(),
                small ? R.layout.widget_small : large ? R.layout.widget_large : R.layout.widget_medium);

        // Thème : le « clair » demande un texte foncé
        boolean light = d.theme.equals("clair");
        int ink = light ? 0xFF1B1530 : 0xFFFFFFFF, soft = light ? 0xA61B1530 : 0xD9FFFFFF;
        v.setInt(android.R.id.background, "setBackgroundResource", background(d.theme));
        v.setInt(R.id.refresh, "setColorFilter", ink);
        int wait = Hearts.pending(c, cfg.me);
        boolean sent = wait == 0 && Hearts.justSent(c);
        v.setInt(R.id.heart, "setBackgroundResource", light ? R.drawable.heart_clair : R.drawable.heart);
        v.setTextViewText(R.id.heart, wait > 0 ? "💜 +" + wait : sent ? (small || large ? "Envoyé ✓" : "✓") : small || large ? "Envoyer 💜" : "💜");
        v.setContentDescription(R.id.heart, wait > 0 ? wait + " en cours d'envoi" : "Envoyer un cœur à " + d.other);
        v.setOnClickPendingIntent(R.id.heart,
                PendingIntent.getBroadcast(c, 8, new Intent(c, DuoWidget.class).setAction(HEART), FLAGS));
        for (int id : new int[]{R.id.together, R.id.quiz, R.id.label_due, R.id.amount_due}) v.setTextColor(id, ink);
        if (!small) {
            for (int id : new int[]{R.id.label_owe, R.id.amount_owe}) v.setTextColor(id, ink);
            for (int id : new int[]{R.id.box_due, R.id.box_owe}) v.setInt(id, "setBackgroundResource", light ? R.drawable.box_clair : R.drawable.box);
            v.setTextColor(R.id.status, soft);
        }
        if (large) for (int id : new int[]{R.id.since, R.id.quiz_sub, R.id.count}) v.setTextColor(id, soft);

        v.setViewVisibility(large ? R.id.us : R.id.together, us ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.together, large || (!small && !quiz) ? d.together : d.togetherShort);
        if (large) v.setTextViewText(R.id.since, d.since);
        // Moyen : les jours et la question partagent la même ligne
        // (dans le moyen, la question garde sa place vide pour laisser le cœur à droite)
        v.setViewVisibility(R.id.quiz, quiz || (!small && !large && (us || d.heart)) ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.heart, d.heart ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.quiz, small ? d.quizShort : large || !us ? d.quiz : w < 310 ? d.quizMini : d.quizShort);
        // Place restante pour les listes : une ligne fait 18 dp
        int used = small ? 28 + (us ? 17 : 0) + (quiz ? 21 : us ? 5 : 0) + (d.accounts ? 44 : 28) + (d.heart ? 35 : 0)
                : large ? 96 + (us ? 24 : 0) + (quiz ? 50 : 0) + (d.accounts ? 62 : 0) + (d.heart ? 8 : 0)
                : 64 + (d.heart ? 34 : us || quiz ? 20 : 0);
        int n = d.lists.size(), room = Math.max(0, (h - used) / 18);
        v.removeAllViews(R.id.rows);
        if (small) v.setViewPadding(R.id.rows, 0, us && !quiz ? Math.round(5 * c.getResources().getDisplayMetrics().density) : 0, 0, 0);
        if (Updater.waiting(c)) {
            RemoteViews up = row(c, R.layout.widget_list, "⬆ Mise à jour : touche ici", ink);
            up.setOnClickPendingIntent(R.id.row, PendingIntent.getActivity(c, 7, new Intent(c, MainActivity.class), FLAGS));
            v.addView(R.id.rows, up);
            room = Math.max(0, room - 1);
        }
        int shown = d.plan(room);
        for (Data.Liste l : d.lists.subList(0, shown)) {
            RemoteViews head = row(c, R.layout.widget_list, l.title + "  " + l.items.size(), ink);
            head.setOnClickPendingIntent(R.id.row, open(c, l.link, 5));
            v.addView(R.id.rows, head);
            for (int k = 0; k < l.take; k++) v.addView(R.id.rows, row(c, R.layout.widget_row, l.items.get(k), soft));
        }
        // La place qui reste sert à la phrase, aux prochaines dates et aux cœurs
        int left = room - shown;
        for (Data.Liste l : d.lists) left -= l.take;
        if (n <= shown) for (String s : d.extras.subList(0, Math.max(0, Math.min(left, d.extras.size())))) v.addView(R.id.rows, row(c, R.layout.widget_list, s, ink));
        if (n == 0 && d.extras.isEmpty() && !us && !quiz && !d.accounts) v.addView(R.id.rows, row(c, R.layout.widget_list, "Duo 💜", ink)); // jamais tout à fait vide
        if (n > shown && room > 0) v.addView(R.id.rows, row(c, R.layout.widget_row, "+ " + (n - shown) + (n - shown > 1 ? " autres listes" : " autre liste"), soft));

        PendingIntent depenses = open(c, "#depenses", 3);
        v.setOnClickPendingIntent(android.R.id.background, open(c, "#nous", 2));
        v.setOnClickPendingIntent(R.id.refresh,
                PendingIntent.getBroadcast(c, 4, new Intent(c, DuoWidget.class).setAction(REFRESH), FLAGS));
        // Ce qu'on doit me rembourser d'abord ; ce que je dois seulement s'il y a quelque chose
        boolean due = d.owesMe > 0;
        String dueLabel = d.other + " te doit", oweLabel = "Tu dois à " + d.other;
        if (small) {
            v.setViewVisibility(R.id.label_due, d.accounts ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.amount_due, d.accounts ? View.VISIBLE : View.INVISIBLE);
            v.setTextViewText(R.id.label_due, due ? dueLabel : oweLabel);
            String amount = Data.money(due ? d.owesMe : d.iOwe);
            v.setTextViewText(R.id.amount_due, amount);
            // un grand montant rétrécit pour tenir à côté de « actualiser » (un caractère fait un peu plus d'une demi-hauteur)
            float fit = (w - 62) / (amount.length() * 0.54f * c.getResources().getConfiguration().fontScale);
            v.setTextViewTextSize(R.id.amount_due, android.util.TypedValue.COMPLEX_UNIT_SP, Math.max(9, Math.min(20, fit)));
            if (d.accounts) v.setOnClickPendingIntent(R.id.right, depenses);
        } else {
            v.setViewVisibility(R.id.right, d.accounts ? View.VISIBLE : View.GONE);
            boolean owe = d.iOwe > 0 && (!due || large || h >= 150); // deux montants seulement si la hauteur suffit
            v.setViewVisibility(R.id.box_due, due ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.box_owe, owe ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.label_due, dueLabel);
            v.setTextViewText(R.id.amount_due, Data.money(d.owesMe));
            v.setTextViewText(R.id.label_owe, oweLabel);
            v.setTextViewText(R.id.amount_owe, Data.money(d.iOwe));
            v.setOnClickPendingIntent(R.id.right, depenses);
            if (large) {
                v.setViewVisibility(R.id.gap, due && owe ? View.VISIBLE : View.GONE);
                v.setViewVisibility(R.id.quiz_sub, quiz ? View.VISIBLE : View.GONE);
                v.setTextViewText(R.id.quiz_sub, d.quizSub);
                v.setTextViewText(R.id.count, n == 0 ? "" : n > 1 ? n + " listes en cours" : "1 liste en cours");
            }
            long at = p.getLong("at", 0);
            v.setTextViewText(R.id.status, err != null ? "⚠ " + err : at == 0 ? ""
                    : "màj " + new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(at)));
        }
        return v;
    }

    /** Mêmes thèmes que dans Duo ; un nom inconnu garde les couleurs d'origine. */
    private static int background(String theme) {
        switch (theme) {
            case "ocean": return R.drawable.bg_ocean;
            case "foret": return R.drawable.bg_foret;
            case "coucher": return R.drawable.bg_coucher;
            case "rose": return R.drawable.bg_rose;
            case "nuit": return R.drawable.bg_nuit;
            case "ardoise": return R.drawable.bg_ardoise;
            case "clair": return R.drawable.bg_clair;
            case "coeurs": return R.drawable.bg_coeurs;
            case "chats": return R.drawable.bg_chats;
            case "canards": return R.drawable.bg_canards;
            case "dinos": return R.drawable.bg_dinos;
            case "pizza": return R.drawable.bg_pizza;
            case "fantomes": return R.drawable.bg_fantomes;
            case "peches": return R.drawable.bg_peches;
            case "crottes": return R.drawable.bg_crottes;
            default: return R.drawable.bg;
        }
    }

    private static RemoteViews row(Context c, int layout, String s, int color) {
        RemoteViews r = new RemoteViews(c.getPackageName(), layout);
        r.setTextViewText(R.id.row, s);
        r.setTextColor(R.id.row, color);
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
