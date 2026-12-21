package be.duo.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;

/**
 * Actualisation en arrière-plan, environ toutes les 5 minutes avec du réseau.
 * Android refuse les tâches répétées de moins de 15 minutes : on enchaîne donc des tâches uniques (FAST_A, FAST_B),
 * et une tâche répétée (SAFETY) relance la chaîne si Android l'a interrompue. Téléphone en veille, Android espace tout.
 */
public class RefreshJob extends JobService {
    private static final int SAFETY = 1, FAST_A = 2, FAST_B = 3, HEARTS = 4;
    private static boolean sending; // une seule tâche d'envoi à la fois
    private static final long MIN = 60 * 1000L;

    private static JobInfo.Builder job(Context c, int id) {
        return new JobInfo.Builder(id, new ComponentName(c, RefreshJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true);
    }

    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js.getPendingJob(SAFETY) == null) js.schedule(job(c, SAFETY).setPeriodic(15 * MIN).build());
        if (js.getPendingJob(FAST_A) == null && js.getPendingJob(FAST_B) == null) next(c, FAST_A);
    }

    private static void next(Context c, int id) {
        c.getSystemService(JobScheduler.class).schedule(job(c, id).setMinimumLatency(5 * MIN).build());
    }

    /** Envoie les cœurs touchés sur le widget, tout de suite ou dès que le réseau revient. */
    static synchronized void hearts(Context c) {
        if (sending) return; // la tâche en cours prendra aussi celui-ci
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js.getPendingJob(HEARTS) != null) return;
        if (Build.VERSION.SDK_INT >= 31 && js.schedule(job(c, HEARTS).setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return;
        js.schedule(job(c, HEARTS).build());
    }

    private static synchronized boolean sending(boolean on) {
        boolean was = sending;
        sending = on;
        return was;
    }

    static void cancel(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        for (int id : new int[]{SAFETY, FAST_A, FAST_B}) js.cancel(id);
    }

    private static boolean hasWidget(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, DuoWidget.class)).length > 0;
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        Context c = getApplicationContext();
        int id = params.getJobId();
        if (id == HEARTS) {
            if (sending(true)) return false;
            new Thread(() -> {
                boolean ok = Hearts.flush(c);
                sending(false);
                jobFinished(params, !ok); // échec : Android réessaie plus tard, de plus en plus espacé
                Config cfg = Config.load(c);
                if (ok && cfg != null && Hearts.pending(c, cfg.me) > 0) hearts(c); // touché à la toute dernière seconde
            }).start();
            return true;
        }
        new Thread(() -> {
            Data.refresh(c);
            if (hasWidget(c)) {
                // Reprogrammer le même numéro arrêterait la tâche en cours : on alterne entre deux numéros
                if (id == SAFETY) schedule(c);
                else next(c, id == FAST_A ? FAST_B : FAST_A);
            }
            Updater.auto(c); // en dernier : une mise à jour redémarre l'app
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return params.getJobId() == HEARTS; // les autres : la tâche répétée relancera la chaîne
    }
}
