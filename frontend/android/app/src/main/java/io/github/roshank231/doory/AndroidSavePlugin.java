package io.github.roshank231.doory;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "AndroidSave")
public class AndroidSavePlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        File source = cacheFile(call);
        String filename = call.getString("filename");
        if (source == null || !source.isFile() || filename == null || filename.isBlank()) {
            call.reject("The export is unavailable.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mime", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "onDestination");
    }

    @ActivityCallback
    private void onDestination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri destination = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || destination == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        File source = cacheFile(call);
        if (source == null) {
            call.reject("The export is unavailable.");
            return;
        }
        bridge.execute(() -> {
            try (
                FileInputStream input = new FileInputStream(source);
                OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")
            ) {
                if (output == null) throw new IOException("No stream for the chosen destination");
                byte[] buffer = new byte[64 * 1024];
                int length;
                while ((length = input.read(buffer)) != -1) {
                    output.write(buffer, 0, length);
                }
            } catch (IOException | SecurityException error) {
                call.reject("Couldn’t write the export to that location.", error);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    private File cacheFile(PluginCall call) {
        String name = call.getString("cacheName", "");
        if (!name.matches("doory-export-[a-f0-9-]{36}\\.tmp")) return null;
        return new File(getContext().getCacheDir(), name);
    }
}
