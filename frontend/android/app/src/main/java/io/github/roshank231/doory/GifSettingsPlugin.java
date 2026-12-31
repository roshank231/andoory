package io.github.roshank231.doory;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "GifSettings")
public class GifSettingsPlugin extends Plugin {
    private static final String ALIAS = "andoory.klipy";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private ConnectivityManager connectivity;

    // WebView may report "online" before Android has validated the new connection.
    private final ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
        @Override
        public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
            bridge.triggerWindowJSEvent("andoory:gif-connection");
        }

        @Override
        public void onLost(Network network) {
            bridge.triggerWindowJSEvent("andoory:gif-connection");
        }
    };

    @Override
    public void load() {
        connectivity = getContext().getSystemService(ConnectivityManager.class);
        connectivity.registerDefaultNetworkCallback(callback);
    }

    @Override
    protected void handleOnDestroy() {
        connectivity.unregisterNetworkCallback(callback);
    }

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences(ALIAS, Context.MODE_PRIVATE);
    }

    private SecretKey encryptionKey() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build());
        return generator.generateKey();
    }

    @PluginMethod
    public void connection(PluginCall call) {
        NetworkCapabilities network = connectivity.getNetworkCapabilities(connectivity.getActiveNetwork());
        call.resolve(new JSObject().put("online", network != null && network.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)));
    }

    @PluginMethod
    public void read(PluginCall call) {
        SharedPreferences prefs = preferences();
        JSObject result = new JSObject().put("disabled", prefs.getBoolean("disabled", false));
        String encrypted = prefs.getString("key", null);
        if (encrypted != null) {
            try {
                byte[] iv = Base64.decode(prefs.getString("iv", ""), Base64.NO_WRAP);
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.DECRYPT_MODE, encryptionKey(), new GCMParameterSpec(128, iv));
                byte[] bytes = cipher.doFinal(Base64.decode(encrypted, Base64.NO_WRAP));
                result.put("key", new String(bytes, StandardCharsets.UTF_8));
            } catch (GeneralSecurityException | IOException | IllegalArgumentException error) {
                // Restoring a backup on another device cannot restore its hardware-backed key.
                result.put("needsKey", true);
            }
        }
        call.resolve(result);
    }

    @PluginMethod
    public void write(PluginCall call) {
        SharedPreferences.Editor prefs = preferences().edit().putBoolean("disabled", call.getBoolean("disabled", false));
        String key = call.getString("key");
        if (key != null && key.isEmpty()) {
            prefs.remove("key").remove("iv");
        } else if (key != null) {
            try {
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.ENCRYPT_MODE, encryptionKey());
                byte[] encrypted = cipher.doFinal(key.getBytes(StandardCharsets.UTF_8));
                prefs.putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP));
                prefs.putString("key", Base64.encodeToString(encrypted, Base64.NO_WRAP));
            } catch (GeneralSecurityException | IOException error) {
                call.reject("Could not protect the GIF search key.");
                return;
            }
        }
        if (prefs.commit()) call.resolve();
        else call.reject("Could not save the GIF settings.");
    }
}
