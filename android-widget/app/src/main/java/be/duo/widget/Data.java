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

/** Lecture de data.json et résumé affiché par le widget (la seule écriture est dans Hearts). */
final class Data {
    /** Une liste où il reste quelque chose : titre, contenu et lien vers la liste dans Duo. */
    static final class Liste {
        String id, title, link;
        int rank;
        long createdAt;
        final List<String> items = new ArrayList<>();
        int take; // lignes de contenu affichées
    }

    final List<Liste> lists = new ArrayList<>();
    String quiz = "", quizShort = "", quizMini = "", quizSub = "";
    String together = "", togetherShort = "", since = ""; // vides tant que la date n'est pas choisie
    String theme = ""; // choisi dans Duo → Réglages → Widget
    boolean accounts, heart; // idem : montants (cachés à zéro) et bouton 💜
    final List<String> extras = new ArrayList<>(); // ce qui prend la place restante : phrase, prochaines dates, cœurs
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
        JSONObject meta = data.optJSONObject("meta"), themes = meta == null ? null : meta.optJSONObject("widget");
        if (themes != null) d.theme = themes.optString(me);
        JSONObject all = meta == null ? null : meta.optJSONObject("widgetShow"), show = all == null ? null : all.optJSONObject(me);
        if (show == null) show = new JSONObject(); // tout est affiché tant qu'on n'a rien décoché
        if (show.optBoolean("listes", true)) d.lists.addAll(lists(data));
        if (show.optBoolean("question", true)) d.question(data, me);
        if (show.optBoolean("jours", true)) d.couple(data);
        if (show.optBoolean("dates", true)) d.extras.addAll(dates(data));
        String hearts = show.optBoolean("coeurs", true) ? hearts(data, me) : "";
        if (!hearts.isEmpty()) d.extras.add(Math.min(1, d.extras.size()), hearts); // juste après la date la plus proche
        JSONObject texts = meta == null ? null : meta.optJSONObject("widgetText");
        String phrase = texts == null ? "" : texts.optString(me).trim();
        if (!phrase.isEmpty()) d.extras.add(0, phrase);
        d.heart = show.optBoolean("bouton", true);
        for (JSONObject x : live(data, "expenses")) {
            String split = x.optString("split");
            boolean settled = !x.isNull("settled") && !x.optString("settled").isEmpty();
            if (split.equals("settle") || settled) continue;
            long a = x.optLong("amount");
            if (split.equals("half")) a = Math.round(a / 2.0); // très anciennes dépenses partagées
            if (x.optString("payer").equals(me)) d.owesMe += a; // payer = à qui on doit
            else d.iOwe += a;
        }
        d.accounts = show.optBoolean("comptes", true) && d.owesMe + d.iOwe > 0;
        return d;
    }

    /** Mêmes listes et même ordre que dans Duo, sans les listes vides. */
    private static List<Liste> lists(JSONObject data) {
        List<Liste> all = new ArrayList<>();
        JSONObject saved = data.optJSONObject("lists");
        if (saved == null) saved = new JSONObject();
        String[][] base = {{"courses", "Courses", "🛒"}, {"todo", "À faire", "✅"}};
        for (int i = 0; i < base.length; i++) {
            JSONObject o = saved.optJSONObject(base[i][0]);
            if (o != null && o.optBoolean("hidden")) continue;
            Liste l = liste(base[i][0], o == null ? "" : o.optString("name"), base[i][1], o == null ? "" : o.optString("emoji"), base[i][2]);
            l.rank = i;
            all.add(l);
        }
        for (JSONObject o : live(data, "lists")) {
            String id = o.optString("id"), kind = o.optString("kind");
            if (id.isEmpty() || id.equals("courses") || id.equals("todo") || o.optBoolean("hidden")) continue;
            Liste l = liste(id, o.optString("name"), "Liste", o.optString("emoji"), "📝");
            l.rank = kind.equals("shop") ? 0 : kind.equals("todo") ? 1 : 2;
            l.createdAt = o.optLong("createdAt", 1);
            all.add(l);
        }
        Collections.sort(all, (x, y) -> x.rank != y.rank ? Integer.compare(x.rank, y.rank) : Long.compare(x.createdAt, y.createdAt));
        List<JSONObject> items = live(data, "items"), tasks = live(data, "tasks");
        java.util.Comparator<JSONObject> recent = (x, y) -> Long.compare(y.optLong("createdAt"), x.optLong("createdAt"));
        Collections.sort(items, recent);
        Collections.sort(tasks, recent);
        List<Liste> out = new ArrayList<>();
        for (Liste l : all) {
            boolean courses = l.id.equals("courses");
            for (JSONObject t : courses ? items : tasks) {
                if (t.optBoolean("done") || (!courses && !l.id.equals(t.optString("list")))) continue;
                int q = t.optInt("qty", 1);
                l.items.add("• " + t.optString("name") + (q > 1 ? " ×" + q : ""));
            }
            if (!l.items.isEmpty()) out.add(l);
        }
        return out;
    }

    private static Liste liste(String id, String name, String defName, String emoji, String defEmoji) {
        Liste l = new Liste();
        l.id = id;
        l.title = (emoji.isEmpty() ? defEmoji : emoji) + " " + (name.isEmpty() ? defName : name);
        l.link = id.equals("courses") ? "#courses" : "#liste-" + android.net.Uri.encode(id);
        return l;
    }

    /** Répartit la place : d'abord toutes les listes avec leur nombre, puis leur contenu. Renvoie le nombre de listes affichées. */
    int plan(int room) {
        for (Liste l : lists) l.take = 0;
        if (lists.size() > room) return Math.max(0, room - 1);
        int left = room - lists.size();
        for (boolean moved = true; left > 0 && moved; ) {
            moved = false;
            for (Liste l : lists) {
                if (left > 0 && l.take < l.items.size()) {
                    l.take++;
                    left--;
                    moved = true;
                }
            }
        }
        return lists.size();
    }

    /** Question du jour : qui a répondu ? La réponse elle-même n'est jamais affichée. */
    private void question(JSONObject data, String me) {
        String day = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new java.util.Date());
        JSONObject mine = answer(data, day, me), theirs = answer(data, day, me.equals("a") ? "b" : "a");
        if (theirs != null && mine == null) {
            quiz = "👀 " + other + " a répondu à la question du jour";
            quizShort = "👀 " + other + " a répondu !";
            quizMini = "👀 À toi !";
            quizSub = "Réponds pour voir sa réponse";
        } else if (theirs != null) {
            return; // vous avez répondu tous les deux : plus rien à signaler aujourd'hui
        } else if (mine != null) {
            quiz = "⏳ " + other + " n'a pas encore répondu";
            quizShort = "⏳ " + other + " doit répondre";
            quizMini = "⏳ En attente";
            quizSub = mine.optString("q");
        } else {
            quiz = "❓ La question du jour t'attend";
            quizShort = "❓ Question du jour";
            quizMini = "❓ Question";
            quizSub = "Réponds en premier";
        }
    }

    /** « 💜 1 234 jours ensemble », comme dans l'onglet Nous. */
    private void couple(JSONObject data) {
        JSONObject dates = data.optJSONObject("dates"), o = dates == null ? null : dates.optJSONObject("couple");
        if (o == null || o.optBoolean("deleted")) return;
        try {
            java.time.LocalDate from = java.time.LocalDate.parse(o.optString("date")), now = java.time.LocalDate.now();
            long n = Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(from, now));
            togetherShort = "💜 " + NumberFormat.getIntegerInstance(new Locale("fr", "BE")).format(n) + (n > 1 ? " jours" : " jour");
            together = togetherShort + " ensemble";
            long months = Math.max(0, java.time.temporal.ChronoUnit.MONTHS.between(from, now)), y = months / 12, m = months % 12;
            since = (y > 0 ? y + (y > 1 ? " ans" : " an") : "") + (y > 0 && m > 0 ? " et " : "") + (m > 0 ? m + " mois" : "");
        } catch (java.time.DateTimeException e) {
            // date illisible : on n'affiche rien
        }
    }

    /** Les trois prochaines dates de l'onglet Nous : « 🎂 12 j · Anniversaire » (le nombre d'abord, le nom peut être coupé). */
    private static List<String> dates(JSONObject data) {
        java.time.LocalDate now = java.time.LocalDate.now();
        List<Object[]> found = new ArrayList<>();
        for (JSONObject o : live(data, "dates")) {
            try {
                boolean couple = o.optString("id").equals("couple");
                java.time.LocalDate from = java.time.LocalDate.parse(o.optString("date")), next = from;
                if (couple || o.optBoolean("yearly")) for (int y = Math.max(0, now.getYear() - from.getYear()); next.isBefore(now); y++) next = from.plusYears(y);
                long n = java.time.temporal.ChronoUnit.DAYS.between(now, next);
                int years = next.getYear() - from.getYear();
                if (n < 0 || (couple && years < 1)) continue;
                String title = couple ? years + (years > 1 ? " ans ensemble" : " an ensemble") : o.optString("title");
                found.add(new Object[]{n, (couple ? "🎉" : o.optString("emoji", "📅")) + " " + (n == 0 ? "Aujourd'hui" : n == 1 ? "Demain" : n + " j") + " · " + title});
            } catch (java.time.DateTimeException e) {
                // date illisible : on la saute
            }
        }
        Collections.sort(found, (x, y) -> Long.compare((Long) x[0], (Long) y[0]));
        List<String> out = new ArrayList<>();
        for (Object[] f : found.subList(0, Math.min(3, found.size()))) out.add((String) f[1]);
        return out;
    }

    /** Cœurs reçus et envoyés depuis lundi, tous téléphones confondus. */
    private static String hearts(JSONObject data, String me) {
        String wk = java.time.LocalDate.now().with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY)).toString();
        int in = 0, out = 0;
        for (JSONObject r : live(data, "pokes")) {
            if (!r.optString("type").equals("coeur") || !r.optString("wk").equals(wk)) continue;
            if (r.optString("who").equals(me)) out += r.optInt("wn");
            else in += r.optInt("wn");
        }
        return in + out == 0 ? "" : "💌 " + in + (in > 1 ? " reçus" : " reçu") + ", " + out + (out > 1 ? " envoyés" : " envoyé");
    }

    private static JSONObject answer(JSONObject data, String day, String who) {
        JSONObject all = data.optJSONObject("answers"), r = all == null ? null : all.optJSONObject(day + "|" + who);
        return r == null || r.optBoolean("deleted") ? null : r;
    }

    static String money(long cents) {
        return NumberFormat.getCurrencyInstance(new Locale("fr", "BE")).format(cents / 100.0);
    }
}
