package com.trastealabs.dosier;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Recibe archivos compartidos desde otras apps (menú «Compartir» de Android).
 *
 * Copia cada archivo a la caché de la app y avisa a la parte web con el evento
 * «shareReceived». Funciona tanto si la app ya estaba abierta (onNewIntent) como si el
 * propio «Compartir» la arranca: en ese caso el aviso se retiene hasta que la web escucha.
 */
@CapacitorPlugin(name = "ShareTarget")
public class ShareTargetPlugin extends Plugin {

    private static final String TAG = "ShareTarget";

    @Override
    public void load() {
        if (getActivity() != null) handleIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handleIntent(intent);
    }

    /** La web lo llama al terminar de procesar un envío, para no repetirlo al volver a la app. */
    @PluginMethod
    public void clear(PluginCall call) {
        if (getActivity() != null) getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        call.resolve();
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;

        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri uri = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                : legacyStream(intent);
            if (uri != null) uris.add(uri);
        } else {
            ArrayList<Uri> list = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class)
                : legacyStreams(intent);
            if (list != null) uris.addAll(list);
        }

        JSArray files = new JSArray();
        for (Uri uri : uris) {
            JSObject file = copyToCache(uri);
            if (file != null) files.put(file);
        }
        // Un enlace compartido (el pedido, el manual en la web) llega como texto.
        String text = Intent.ACTION_SEND.equals(action) ? intent.getStringExtra(Intent.EXTRA_TEXT) : null;
        if (files.length() == 0 && (text == null || text.trim().isEmpty())) return;

        JSObject data = new JSObject();
        data.put("files", files);
        if (text != null) data.put("text", text);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (subject != null) data.put("title", subject);
        notifyListeners("shareReceived", data, true);
    }

    @SuppressWarnings("deprecation")
    private Uri legacyStream(Intent intent) {
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    @SuppressWarnings("deprecation")
    private ArrayList<Uri> legacyStreams(Intent intent) {
        return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
    }

    private JSObject copyToCache(Uri uri) {
        ContentResolver resolver = getContext().getContentResolver();
        String name = displayName(resolver, uri);
        String mime = resolver.getType(uri);
        File dir = new File(getContext().getCacheDir(), "shared");
        if (!dir.exists() && !dir.mkdirs()) return null;
        // Nombre seguro y único dentro de la caché.
        String safe = name.replaceAll("[^\\w.\\- ]", "_");
        File out = new File(dir, System.currentTimeMillis() + "-" + safe);
        try (InputStream in = resolver.openInputStream(uri); OutputStream os = new FileOutputStream(out)) {
            if (in == null) return null;
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
        } catch (Exception e) {
            Log.e(TAG, "No se pudo copiar el archivo compartido", e);
            return null;
        }
        JSObject file = new JSObject();
        file.put("path", Uri.fromFile(out).toString());
        file.put("name", name);
        file.put("mimeType", mime != null ? mime : "application/octet-stream");
        file.put("size", out.length());
        return file;
    }

    private String displayName(ContentResolver resolver, Uri uri) {
        try (Cursor c = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (Exception ignored) {
            // Algunos proveedores no permiten consultar el nombre.
        }
        String last = uri.getLastPathSegment();
        return last != null ? last : "archivo";
    }
}
