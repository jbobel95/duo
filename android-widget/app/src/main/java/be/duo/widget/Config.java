package be.duo.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Connexion à Duo (dépôt, jeton, personne), chiffrée avec une clé qui ne quitte pas le téléphone. */
final class Config {
    private static final String KEY = "duo";
    final String repo, token, path;
    String me;

    Config(String repo, String token, String path, String me) {
        this.repo = repo;
        this.token = token;
        this.path = path;
        this.me = me;
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("duo", Context.MODE_PRIVATE);
    }

    /** Lit un code « DUO-… » fourni par l'app Duo. */
    static Config decode(String code) throws Exception {
        String s = code == null ? "" : code.replaceAll("\\s", "");
        if (!s.startsWith("DUO-")) throw new Exception("Ce n'est pas un code Duo (il commence par « DUO- »).");
        try {
            JSONObject o = new JSONObject(new String(Base64.decode(s.substring(4), Base64.DEFAULT), StandardCharsets.UTF_8));
            String repo = o.getString("r"), token = o.getString("t"), path = o.optString("p", "data.json");
            if (!repo.matches("[\\w.-]+/[\\w.-]+") || token.isEmpty()) throw new Exception();
            return new Config(repo, token, path.isEmpty() ? "data.json" : path, "a");
        } catch (Exception e) {
            throw new Exception("Code incomplet. Recommence depuis Duo.");
        }
    }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY)) return (SecretKey) ks.getKey(KEY, null);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return g.generateKey();
    }

    void save(Context c) throws Exception {
        String json = new JSONObject().put("r", repo).put("t", token).put("p", path).put("me", me).toString();
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, key());
        byte[] out = x.doFinal(json.getBytes(StandardCharsets.UTF_8));
        prefs(c).edit()
                .putString("iv", Base64.encodeToString(x.getIV(), Base64.NO_WRAP))
                .putString("cfg", Base64.encodeToString(out, Base64.NO_WRAP))
                .commit();
    }

    static Config load(Context c) {
        try {
            String iv = prefs(c).getString("iv", null), cfg = prefs(c).getString("cfg", null);
            if (iv == null || cfg == null) return null;
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            JSONObject o = new JSONObject(new String(x.doFinal(Base64.decode(cfg, Base64.NO_WRAP)), StandardCharsets.UTF_8));
            return new Config(o.getString("r"), o.getString("t"), o.getString("p"), o.getString("me"));
        } catch (Exception e) {
            return null; // clé perdue ou données illisibles : il suffira de reconnecter depuis Duo
        }
    }

    static void clear(Context c) {
        prefs(c).edit().clear().commit();
        Data.file(c).delete();
    }
}
