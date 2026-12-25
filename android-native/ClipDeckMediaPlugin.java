package com.alex.clipdeck;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(name = "ClipDeckMedia")
public class ClipDeckMediaPlugin extends Plugin {
    private static final String PREFS_NAME = "clipdeck_media_prefs";
    private static final String KEY_TREE_URI = "picked_tree_uri";
    private static final String KEY_TREE_NAME = "picked_tree_name";
    private static final String APP_FOLDER = "ClipDeck";

    private static class SaveSession {
        OutputStream outputStream;
        Uri mediaUri;
        File legacyFile;
        String mimeType;
        String displayPath;
        boolean isMediaStorePending;
        boolean isShareCache;
    }

    private final Map<String, SaveSession> sessions = new ConcurrentHashMap<>();

    private String sanitizeName(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return "clip.mp4";
        }
        String name = raw.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_")
                         .replaceAll("\\.\\.+", ".")
                         .trim();
        if (name.startsWith(".") || name.isEmpty()) {
            name = "clip_" + name;
        }
        if (name.length() > 140) {
            int dot = name.lastIndexOf('.');
            String ext = dot > 0 ? name.substring(dot) : "";
            name = name.substring(0, Math.min(120, name.length())) + ext;
        }
        return name;
    }

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void getPickedFolder(PluginCall call) {
        String uriStr = getPrefs().getString(KEY_TREE_URI, null);
        String name = getPrefs().getString(KEY_TREE_NAME, null);
        if (uriStr == null || name == null) {
            call.resolve(new JSObject());
            return;
        }
        JSObject ret = new JSObject();
        ret.put("uri", uriStr);
        ret.put("name", name);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        );
        startActivityForResult(call, intent, "onFolderPicked");
    }

    @ActivityCallback
    private void onFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Folder selection canceled");
            return;
        }
        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            call.reject("No folder URI returned");
            return;
        }
        try {
            int takeFlags = result.getData().getFlags() &
                (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if (takeFlags == 0) {
                takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            }
            getContext().getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
        } catch (SecurityException ignored) {
            // Some OEM document providers still allow writes within the session
        }

        String displayName = resolveFolderName(treeUri);
        getPrefs().edit()
            .putString(KEY_TREE_URI, treeUri.toString())
            .putString(KEY_TREE_NAME, displayName)
            .apply();

        JSObject ret = new JSObject();
        ret.put("uri", treeUri.toString());
        ret.put("name", displayName);
        call.resolve(ret);
    }

    private String resolveFolderName(Uri treeUri) {
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            try (Cursor cursor = getContext().getContentResolver().query(
                docUri,
                new String[]{OpenableColumns.DISPLAY_NAME},
                null, null, null
            )) {
                if (cursor != null && cursor.moveToFirst()) {
                    String n = cursor.getString(0);
                    if (n != null && !n.isEmpty()) return n;
                }
            }
            if (docId != null && docId.contains(":")) {
                String tail = docId.substring(docId.indexOf(':') + 1);
                if (!tail.isEmpty()) return tail;
            }
        } catch (Exception ignored) {
        }
        return "Selected folder";
    }

    @PluginMethod
    public void beginSave(PluginCall call) {
        String filename = sanitizeName(call.getString("filename", "clip.mp4"));
        String mimeType = call.getString("mimeType", "video/mp4");
        String destination = call.getString("destination", "gallery");
        boolean isAudio = mimeType != null && mimeType.startsWith("audio/");

        ContentResolver resolver = getContext().getContentResolver();
        SaveSession session = new SaveSession();
        session.mimeType = mimeType != null ? mimeType : "application/octet-stream";

        try {
            if ("share".equals(destination)) {
                File dir = new File(getContext().getCacheDir(), "shared_clips");
                if (!dir.exists()) dir.mkdirs();
                File out = new File(dir, filename);
                session.legacyFile = out;
                session.outputStream = new FileOutputStream(out);
                session.displayPath = "Share sheet";
                session.isShareCache = true;
            } else if ("choose".equals(destination)) {
                String treeStr = getPrefs().getString(KEY_TREE_URI, null);
                if (treeStr == null) {
                    call.reject("No folder selected yet");
                    return;
                }
                Uri treeUri = Uri.parse(treeStr);
                String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                Uri parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);
                Uri created = DocumentsContract.createDocument(resolver, parentUri, session.mimeType, filename);
                if (created == null) {
                    call.reject("Could not create file in chosen folder");
                    return;
                }
                OutputStream os = resolver.openOutputStream(created, "w");
                if (os == null) {
                    call.reject("Could not open output stream for chosen folder");
                    return;
                }
                session.mediaUri = created;
                session.outputStream = os;
                session.displayPath = getPrefs().getString(KEY_TREE_NAME, "Chosen folder") + "/" + filename;
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                values.put(MediaStore.MediaColumns.MIME_TYPE, session.mimeType);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                Uri collection;
                String relDir;
                if ("downloads".equals(destination)) {
                    collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                    relDir = Environment.DIRECTORY_DOWNLOADS + "/" + APP_FOLDER;
                } else if ("music".equals(destination) || (isAudio && "gallery".equals(destination))) {
                    collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
                    relDir = Environment.DIRECTORY_MUSIC + "/" + APP_FOLDER;
                } else {
                    collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                    relDir = Environment.DIRECTORY_MOVIES + "/" + APP_FOLDER;
                }
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, relDir);

                Uri inserted = resolver.insert(collection, values);
                if (inserted == null) {
                    call.reject("Could not create media entry in " + relDir);
                    return;
                }
                OutputStream os = resolver.openOutputStream(inserted, "w");
                if (os == null) {
                    resolver.delete(inserted, null, null);
                    call.reject("Could not open media output stream");
                    return;
                }
                session.mediaUri = inserted;
                session.outputStream = os;
                session.isMediaStorePending = true;
                session.displayPath = relDir;
            } else {
                String baseDir = "downloads".equals(destination)
                    ? Environment.DIRECTORY_DOWNLOADS
                    : ("music".equals(destination) || isAudio)
                        ? Environment.DIRECTORY_MUSIC
                        : Environment.DIRECTORY_MOVIES;
                File dir = new File(Environment.getExternalStoragePublicDirectory(baseDir), APP_FOLDER);
                if (!dir.exists()) dir.mkdirs();
                File out = new File(dir, filename);
                session.legacyFile = out;
                session.outputStream = new FileOutputStream(out);
                session.displayPath = baseDir + "/" + APP_FOLDER;
            }

            String sessionId = UUID.randomUUID().toString();
            sessions.put(sessionId, session);

            JSObject ret = new JSObject();
            ret.put("sessionId", sessionId);
            ret.put("displayPath", session.displayPath);
            call.resolve(ret);
        } catch (Exception e) {
            closeQuietly(session.outputStream);
            call.reject("Save failed: " + (e.getMessage() != null ? e.getMessage() : "unknown error"));
        }
    }

    @PluginMethod
    public void appendChunk(PluginCall call) {
        String sessionId = call.getString("sessionId");
        String chunkBase64 = call.getString("chunkBase64");
        SaveSession session = sessionId != null ? sessions.get(sessionId) : null;
        if (session == null || session.outputStream == null) {
            call.reject("Invalid save session");
            return;
        }
        if (chunkBase64 == null) {
            call.resolve();
            return;
        }
        try {
            byte[] bytes = Base64.decode(chunkBase64, Base64.DEFAULT);
            session.outputStream.write(bytes);
            call.resolve();
        } catch (Exception e) {
            call.reject("Write failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void finishSave(PluginCall call) {
        String sessionId = call.getString("sessionId");
        SaveSession session = sessionId != null ? sessions.remove(sessionId) : null;
        if (session == null) {
            call.reject("Invalid save session");
            return;
        }
        try {
            if (session.outputStream != null) {
                session.outputStream.flush();
                session.outputStream.close();
                session.outputStream = null;
            }

            String uriStr = "";
            if (session.isMediaStorePending && session.mediaUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues clear = new ContentValues();
                clear.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContext().getContentResolver().update(session.mediaUri, clear, null, null);
                uriStr = session.mediaUri.toString();
            } else if (session.isShareCache && session.legacyFile != null) {
                Uri fpUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    session.legacyFile
                );
                uriStr = fpUri.toString();
            } else if (session.legacyFile != null) {
                MediaScannerConnection.scanFile(
                    getContext(),
                    new String[]{session.legacyFile.getAbsolutePath()},
                    new String[]{session.mimeType},
                    null
                );
                uriStr = Uri.fromFile(session.legacyFile).toString();
            } else if (session.mediaUri != null) {
                uriStr = session.mediaUri.toString();
            }

            JSObject ret = new JSObject();
            ret.put("uri", uriStr);
            ret.put("displayPath", session.displayPath);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Finalize failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void abortSave(PluginCall call) {
        String sessionId = call.getString("sessionId");
        SaveSession session = sessionId != null ? sessions.remove(sessionId) : null;
        if (session != null) {
            closeQuietly(session.outputStream);
            try {
                if (session.isMediaStorePending && session.mediaUri != null) {
                    getContext().getContentResolver().delete(session.mediaUri, null, null);
                } else if (session.legacyFile != null && session.legacyFile.exists()) {
                    session.legacyFile.delete();
                }
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void shareSaved(PluginCall call) {
        String uriStr = call.getString("uri");
        String mimeType = call.getString("mimeType", "video/mp4");
        String title = call.getString("title", "ClipDeck Clip");
        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("Missing URI to share");
            return;
        }
        try {
            Uri uri = Uri.parse(uriStr);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mimeType);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, title);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Share failed: " + e.getMessage());
        }
    }

    private void closeQuietly(OutputStream os) {
        if (os == null) return;
        try {
            os.close();
        } catch (Exception ignored) {
        }
    }
}
