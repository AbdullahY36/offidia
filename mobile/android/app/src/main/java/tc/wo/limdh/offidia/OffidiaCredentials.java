package tc.wo.limdh.offidia;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "OffidiaCredentials")
public class OffidiaCredentials extends Plugin {
    private static final String ALIAS = "offidia-webdav";

    private SharedPreferences vault() {
        return getContext().getSharedPreferences("offidia_credentials", Context.MODE_PRIVATE);
    }

    private synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey key = (SecretKey) store.getKey(ALIAS, null);
        if (key != null) return key;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    private String id(PluginCall call) {
        return UUID.fromString(call.getString("id", "")).toString();
    }

    @PluginMethod
    public void set(PluginCall call) {
        try {
            String id = id(call);
            JSObject data = new JSObject();
            data.put("username", call.getString("username", ""));
            data.put("password", call.getString("password", ""));
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            cipher.updateAAD(id.getBytes(StandardCharsets.UTF_8));
            String encrypted = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" +
                    Base64.encodeToString(cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
            if (!vault().edit().putString(id, encrypted).commit()) throw new IllegalStateException();
            call.resolve();
        } catch (Exception exception) {
            call.reject("WebDAV credentials could not be saved.");
        }
    }

    @PluginMethod
    public void get(PluginCall call) {
        try {
            String id = id(call);
            String encrypted = vault().getString(id, "");
            String[] fields = encrypted.split(":");
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(fields[0], Base64.NO_WRAP)));
            cipher.updateAAD(id.getBytes(StandardCharsets.UTF_8));
            byte[] plaintext = cipher.doFinal(Base64.decode(fields[1], Base64.NO_WRAP));
            call.resolve(new JSObject(new String(plaintext, StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            call.reject("WebDAV credentials could not be restored.");
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        try {
            if (!vault().edit().remove(id(call)).commit()) throw new IllegalStateException();
            call.resolve();
        } catch (Exception exception) {
            call.reject("WebDAV credentials could not be removed.");
        }
    }
}
