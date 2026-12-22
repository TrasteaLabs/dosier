package com.trastealabs.dosier;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Recibe archivos compartidos desde otras apps (menú «Compartir» de Android).
 *
 * Copia cada archivo a la caché de la app (en segundo plano) y avisa a la parte web con el evento
 * «shareReceived», que dice también cuántos no se pudieron copiar. Funciona tanto si la app ya estaba abierta (onNewIntent) como si el
 * propio «Compartir» la arranca: en ese caso el aviso se retiene hasta que la web escucha.
 */
@CapacitorPlugin(name = "ShareTarget")
public class ShareTargetPlugin extends Plugin {

    private static final String TAG = "ShareTarget";
    /** Si copiar tarda más de esto, la web lo dice («Recibiendo…»). */
    private static final long SLOW_MS = 700;
    /** Cada envío lleva su marca, y aquí queda la del último guardado: si Android cierra la app justo después, no se repite. */
    private static final String EXTRA_ID = "com.trastealabs.dosier.SHARE_ID";
    private static final String PREFS = "share";
    private static final String DONE = "done";

    /** De uno en uno y fuera del hilo principal: diez fotos grandes dejaban la pantalla congelada. */
    private final ExecutorService copier = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private int counter = 0;
    /** Capacitor entrega el envío que abre la app dos veces (load y onNewIntent): se atiende una. */
    private Intent last;
    /** Los envíos sin guardar, por su marca y en el orden en que llegaron. */
    private final LinkedHashMap<String, Intent> pending = new LinkedHashMap<>();

    @Override
    public void load() {
        if (getActivity() != null) handleIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        // MainActivity guarda el envío en curso, para ofrecerlo otra vez si Android cierra la app antes de guardarlo.
        if (isShare(intent) && getActivity() != null) getActivity().setIntent(intent);
        handleIntent(intent);
    }

    /** La web lo llama al guardar o dejar un envío, para no repetirlo al volver a la app. Si queda otro, le toca. */
    @PluginMethod
    public void clear(PluginCall call) {
        String id = call.getString("id");
        if (id != null) prefs(getContext()).edit().putString(DONE, id).apply();
        main.post(() -> {
            if (id != null) pending.remove(id);
            if (getActivity() != null) {
                Intent next = new Intent(Intent.ACTION_MAIN);
                for (Intent i : pending.values()) next = i;
                getActivity().setIntent(next);
            }
            call.resolve();
        });
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** ¿Es el último envío que se guardó? */
    static boolean isDone(Context context, Intent intent) {
        String id = intent.getStringExtra(EXTRA_ID);
        return id != null && id.equals(prefs(context).getString(DONE, null));
    }

    /** Una foto HEIC elegida como archivo, en JPEG (la web no la puede pintar). Sin `path` si no se pudo. */
    @PluginMethod
    public void toJpeg(PluginCall call) {
        String path = call.getString("path");
        String name = call.getString("name", "foto.heic");
        if (path == null) {
            call.reject("Falta el archivo");
            return;
        }
        copier.execute(() -> {
            File dir = cacheDir();
            File out = dir == null ? null : newFile(dir, HeicConverter.jpegName(name));
            Uri uri = path.startsWith("/") ? Uri.fromFile(new File(path)) : Uri.parse(path);
            JSObject data = new JSObject();
            if (out != null && HeicConverter.convert(getContext(), uri, out)) {
                data.put("path", Uri.fromFile(out).toString());
                data.put("name", HeicConverter.jpegName(name));
            }
            call.resolve(data);
        });
    }

    @Override
    protected void handleOnDestroy() {
        copier.shutdown();
    }

    static boolean isShare(Intent intent) {
        return intent != null && (Intent.ACTION_SEND.equals(intent.getAction()) || Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction()));
    }

    private void handleIntent(Intent intent) {
        if (!isShare(intent) || intent == last) return;
        last = intent;
        if (intent.getStringExtra(EXTRA_ID) == null) intent.putExtra(EXTRA_ID, UUID.randomUUID().toString());
        String id = intent.getStringExtra(EXTRA_ID);
        String action = intent.getAction();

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

        // Un enlace compartido (el pedido, el manual en la web) llega como texto.
        String text = Intent.ACTION_SEND.equals(action) ? intent.getStringExtra(Intent.EXTRA_TEXT) : null;
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (uris.isEmpty() && (text == null || text.trim().isEmpty())) return;
        pending.put(id, intent);

        Runnable slow = () -> notifyListeners("shareSlow", new JSObject(), true);
        if (!uris.isEmpty()) main.postDelayed(slow, SLOW_MS);
        copier.execute(() -> {
            JSArray files = new JSArray();
            for (Uri uri : uris) {
                JSObject file = copyToCache(uri);
                if (file != null) files.put(file);
            }
            JSObject data = new JSObject();
            data.put("id", id);
            data.put("files", files);
            data.put("failed", uris.size() - files.length());
            if (text != null) data.put("text", text);
            if (subject != null) data.put("title", subject);
            main.post(() -> {
                main.removeCallbacks(slow);
                notifyListeners("shareReceived", data, true);
            });
        });
    }

    @SuppressWarnings("deprecation")
    private Uri legacyStream(Intent intent) {
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    @SuppressWarnings("deprecation")
    private ArrayList<Uri> legacyStreams(Intent intent) {
        return intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
    }

    private File cacheDir() {
        File dir = new File(getContext().getCacheDir(), "shared");
        return dir.exists() || dir.mkdirs() ? dir : null;
    }

    /** Nombre seguro y único dentro de la caché (varias fotos de una vez pueden llamarse igual). */
    private File newFile(File dir, String name) {
        return new File(dir, System.currentTimeMillis() + "-" + counter++ + "-" + name.replaceAll("[^\\w.\\- ]", "_"));
    }

    private JSObject copyToCache(Uri uri) {
        ContentResolver resolver = getContext().getContentResolver();
        String name;
        String mime;
        File dir = cacheDir();
        if (dir == null) return null;
        try {
            name = displayName(resolver, uri);
            mime = resolver.getType(uri);
        } catch (RuntimeException e) {
            Log.e(TAG, "La otra app no deja leer el archivo", e);
            return null;
        }
        if (HeicConverter.isHeic(name, mime)) {
            String jpeg = HeicConverter.jpegName(name);
            File photo = newFile(dir, jpeg);
            if (HeicConverter.convert(getContext(), uri, photo)) return describe(photo, jpeg, "image/jpeg");
        }
        File out = newFile(dir, name);
        try (InputStream in = resolver.openInputStream(uri); OutputStream os = new FileOutputStream(out)) {
            if (in == null) return null;
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
        } catch (Exception e) {
            Log.e(TAG, "No se pudo copiar el archivo compartido", e);
            out.delete();
            return null;
        }
        return describe(out, name, mime);
    }

    private JSObject describe(File out, String name, String mime) {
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
