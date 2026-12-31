package io.github.roshank231.doory;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import androidx.annotation.RequiresApi;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.UUID;

@CapacitorPlugin(name = "AndroidSave")
public class AndroidSavePlugin extends Plugin {
    private SharedPreferences folders() {
        return getContext().getSharedPreferences("andoory.folders", Context.MODE_PRIVATE);
    }

    private boolean isFolderPurpose(String purpose) {
        return "export".equals(purpose) || "upload".equals(purpose) || "backup".equals(purpose);
    }

    private Uri folder(String purpose) {
        String uri = folders().getString(purpose, null);
        return uri == null ? null : Uri.parse(uri);
    }

    private Uri directory(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    private String displayName(Uri document) {
        try (Cursor cursor = getContext().getContentResolver().query(document, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) return cursor.getString(0);
        } catch (RuntimeException ignored) { }
        return null;
    }

    @PluginMethod
    public void folderSettings(PluginCall call) {
        call.resolve(new JSObject().put("export", folders().getString("exportName", ""))
            .put("upload", folders().getString("uploadName", "")));
    }

    @PluginMethod
    public void chooseFolder(PluginCall call) {
        String purpose = call.getString("purpose");
        if (!isFolderPurpose(purpose)) { call.reject("Invalid folder setting."); return; }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        Uri current = folder(purpose);
        if (current != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, directory(current));
        }
        startActivityForResult(call, intent, "onFolder");
    }

    @ActivityCallback
    private void onFolder(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri picked = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || picked == null) {
            call.resolve(new JSObject().put("selected", false));
            return;
        }
        String purpose = call.getString("purpose", "");
        try {
            int flags = data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            int required = "upload".equals(purpose) ? Intent.FLAG_GRANT_READ_URI_PERMISSION : Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            if ((flags & required) == 0) throw new SecurityException("Folder access was not granted");
            getContext().getContentResolver().takePersistableUriPermission(picked, flags);
            String name = displayName(directory(picked));
            if (name == null || name.isBlank()) name = DocumentsContract.getTreeDocumentId(picked);
            Uri previous = folder(purpose);
            folders().edit().putString(purpose, picked.toString()).putString(purpose + "Name", name).apply();
            if (previous != null && !previous.equals(picked)) releaseUnusedFolder(previous);
            call.resolve(new JSObject().put("selected", true).put("name", name));
        } catch (RuntimeException error) {
            call.reject("Couldn’t keep access to this folder. Choose another folder.", error);
        }
    }

    @PluginMethod
    public void clearFolder(PluginCall call) {
        String purpose = call.getString("purpose");
        if (!isFolderPurpose(purpose)) { call.reject("Invalid folder setting."); return; }
        Uri previous = folder(purpose);
        folders().edit().remove(purpose).remove(purpose + "Name").apply();
        if (previous != null) releaseUnusedFolder(previous);
        call.resolve();
    }

    private void releaseUnusedFolder(Uri uri) {
        if (uri.equals(folder("export")) || uri.equals(folder("upload")) || uri.equals(folder("backup"))) return;
        ContentResolver resolver = getContext().getContentResolver();
        for (android.content.UriPermission grant : resolver.getPersistedUriPermissions()) {
            if (!grant.getUri().equals(uri)) continue;
            int flags = (grant.isReadPermission() ? Intent.FLAG_GRANT_READ_URI_PERMISSION : 0)
                | (grant.isWritePermission() ? Intent.FLAG_GRANT_WRITE_URI_PERMISSION : 0);
            try { resolver.releasePersistableUriPermission(uri, flags); } catch (SecurityException ignored) { }
        }
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        Uri url = Uri.parse(call.getString("url", ""));
        if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getUserInfo() != null) {
            call.reject("This link can’t be opened.");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException error) {
            call.reject("Couldn’t open the link in your browser.", error);
        }
    }

    @PluginMethod
    public void resetApp(PluginCall call) {
        android.app.ActivityManager manager = getContext().getSystemService(android.app.ActivityManager.class);
        if (!manager.clearApplicationUserData()) call.reject("Android couldn’t reset Andoory.");
    }

    @PluginMethod
    public void pickUploads(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, call.getBoolean("multiple", true));
        Uri start = folder("upload");
        if (start != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, directory(start));
        }
        startActivityForResult(call, intent, "onUploads");
    }

    @ActivityCallback
    private void onUploads(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (data == null || result.getResultCode() != Activity.RESULT_OK) {
            call.resolve(new JSObject().put("files", new JSArray()));
            return;
        }
        ArrayList<Uri> picked = new ArrayList<>();
        ClipData clips = data.getClipData();
        if (clips != null) {
            for (int i = 0; i < clips.getItemCount(); i++) picked.add(clips.getItemAt(i).getUri());
        } else if (data.getData() != null) picked.add(data.getData());
        bridge.execute(() -> {
            JSArray files = new JSArray();
            ArrayList<File> cache = new ArrayList<>();
            ContentResolver resolver = getContext().getContentResolver();
            try {
                for (Uri uri : picked) {
                    if (uri == null || !"content".equals(uri.getScheme())) throw new IOException("Invalid image location");
                    File output = new File(getContext().getCacheDir(), "andoory-upload-" + UUID.randomUUID() + ".tmp");
                    cache.add(output);
                    try (InputStream source = resolver.openInputStream(uri); FileOutputStream sink = new FileOutputStream(output)) {
                        if (source == null) throw new IOException("Image unavailable");
                        byte[] buffer = new byte[64 * 1024];
                        int length;
                        long count = 0;
                        while ((length = source.read(buffer)) != -1) {
                            count += length;
                            if (count > 25L * 1024 * 1024) throw new IOException("Choose images smaller than 25 MiB.");
                            sink.write(buffer, 0, length);
                        }
                    }
                    files.put(new JSObject().put("path", output.getAbsolutePath()).put("cacheName", output.getName())
                        .put("name", displayName(uri)).put("mime", resolver.getType(uri)));
                }
                call.resolve(new JSObject().put("files", files));
            } catch (IOException | RuntimeException error) {
                for (File file : cache) file.delete();
                call.reject(error.getMessage() == null ? "Couldn’t read the chosen images." : error.getMessage(), error);
            }
        });
    }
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
        boolean backup = call.getBoolean("backup", false);
        Uri tree = folder(backup ? "backup" : "export");
        if (tree != null) {
            bridge.execute(() -> saveToTree(call, source, tree, filename, mime));
            return;
        }
        if (backup) { call.reject("Choose a backup folder first."); return; }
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

    private void saveToTree(PluginCall call, File source, Uri tree, String filename, String mime) {
        ContentResolver resolver = getContext().getContentResolver();
        Uri output = null;
        try {
            output = DocumentsContract.createDocument(resolver, directory(tree), mime, filename);
            if (output == null) throw new IOException("Could not create the file.");
            copyFile(source, output);
            call.resolve(new JSObject().put("saved", true).put("documentUri", output.toString()));
        } catch (IOException | RuntimeException error) {
            if (output != null) {
                try { DocumentsContract.deleteDocument(resolver, output); } catch (IOException | RuntimeException ignored) { }
            }
            call.reject("Couldn’t save to the chosen folder. Check the folder in Settings.", error);
        }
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
