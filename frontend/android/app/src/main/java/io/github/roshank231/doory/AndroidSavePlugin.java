package io.github.roshank231.doory;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import androidx.annotation.RequiresApi;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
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
    public void share(PluginCall call) {
        File source = cacheFile(call);
        String filename = call.getString("filename", "");
        if (source == null || !source.isFile() || filename.isBlank() || filename.equals(".") || filename.equals("..")
            || filename.contains("/") || filename.contains("\\")) {
            call.reject("The export is unavailable.");
            return;
        }
        bridge.execute(() -> {
            File root = new File(getContext().getCacheDir(), "shared-exports");
            expireShares(root);
            File folder = new File(root, source.getName());
            File export = new File(folder, filename);
            if (!folder.mkdirs() || !source.renameTo(export)) {
                folder.delete();
                call.reject("Couldn’t prepare the export for sharing.");
                return;
            }
            Uri uri;
            try {
                uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", export);
            } catch (IllegalArgumentException error) {
                export.delete();
                folder.delete();
                call.reject("Couldn’t prepare the export for sharing.", error);
                return;
            }
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(call.getString("mime", "application/octet-stream"))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(filename, uri));
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(Intent.createChooser(send, null));
                    call.resolve();
                } catch (ActivityNotFoundException | SecurityException error) {
                    export.delete();
                    folder.delete();
                    call.reject("Couldn’t open Android sharing.", error);
                }
            });
        });
    }

    // A receiving app may open the URI after the chooser closes. Keep recent exports across launches.
    private void expireShares(File root) {
        File[] expired = root.listFiles(file -> file.isDirectory() && file.lastModified() < System.currentTimeMillis() - 86_400_000L);
        if (expired == null) return;
        for (File folder : expired) {
            File[] files = folder.listFiles(File::isFile);
            if (files != null) for (File file : files) file.delete();
            folder.delete();
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        File source = cacheFile(call);
        String filename = call.getString("filename");
        if (source == null || !source.isFile() || filename == null || filename.isBlank()) {
            call.reject("The export is unavailable.");
            return;
        }
        String mime = call.getString("mime", "application/octet-stream");
        if (call.getBoolean("quick", false) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            bridge.execute(() -> saveToDownloads(call, source, filename, mime));
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime);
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
            try {
                copyFile(source, destination);
            } catch (IOException | SecurityException error) {
                call.reject("Couldn’t write the export to that location.", error);
                return;
            }
            call.resolve(new JSObject().put("saved", true).put("documentUri", destination.toString()));
        });
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private void saveToDownloads(PluginCall call, File source, String filename, String mime) {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
        values.put(MediaStore.Downloads.MIME_TYPE, mime);
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri destination = null;
        try {
            destination = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (destination == null) throw new IOException("Could not create a download");
            copyFile(source, destination);
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            if (resolver.update(destination, values, null, null) != 1) throw new IOException("Could not publish the download");
        } catch (IOException | RuntimeException error) {
            if (destination != null) {
                try {
                    resolver.delete(destination, null, null);
                } catch (RuntimeException cleanupError) {
                    error.addSuppressed(cleanupError);
                }
            }
            call.reject("Couldn’t save the export to Downloads.", error);
            return;
        }
        call.resolve(new JSObject().put("saved", true));
    }

    @PluginMethod
    public void openFolder(PluginCall call) {
        String documentUri = call.getString("documentUri");
        getActivity().runOnUiThread(() -> {
            if (documentUri == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                try {
                    getActivity().startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS));
                    call.resolve();
                    return;
                } catch (ActivityNotFoundException ignored) {
                    // Some devices expose Downloads through the system file browser only.
                }
            }
            Intent files = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            files.addCategory(Intent.CATEGORY_OPENABLE);
            files.setType("*/*");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Uri initial = documentUri == null
                    ? DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Download")
                    : Uri.parse(documentUri);
                files.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initial);
            }
            try {
                getActivity().startActivity(files);
                call.resolve();
            } catch (ActivityNotFoundException | SecurityException error) {
                call.reject("Couldn’t open the file browser.", error);
            }
        });
    }

    private void copyFile(File source, Uri destination) throws IOException {
        try (
            FileInputStream input = new FileInputStream(source);
            OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")
        ) {
            if (output == null) throw new IOException("No stream for the chosen destination");
            byte[] buffer = new byte[64 * 1024];
            int length;
            while ((length = input.read(buffer)) != -1) output.write(buffer, 0, length);
        }
    }

    private File cacheFile(PluginCall call) {
        String name = call.getString("cacheName", "");
        if (!name.matches("doory-export-[a-f0-9-]{36}\\.tmp")) return null;
        return new File(getContext().getCacheDir(), name);
    }
}
