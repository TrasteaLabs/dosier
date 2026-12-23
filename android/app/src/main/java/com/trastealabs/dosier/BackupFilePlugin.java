package com.trastealabs.dosier;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;

/**
 * Saca y trae el .zip de la copia de seguridad sin pasarlo por la parte web (decisión 0018): «Guardar como» de Android
 * y la lectura del archivo elegido. Las dos copian en segundo plano, por trozos. El plano de la casa (0021) también sale
 * por «Guardar como», con su tipo.
 */
@CapacitorPlugin(name = "BackupFile")
public class BackupFilePlugin extends Plugin {

    private static final String TAG = "BackupFile";

    /** La misma carpeta que PARTIAL_DIR en src/core/files/nativeIo.ts: lo que quede de un corte se limpia al arrancar. */
    private static final String PARTIAL_DIR = "a-medias";

    /** Abre «Guardar como» y copia allí `path`. Solo termina bien cuando el archivo está escrito entero. */
    @PluginMethod
    public void saveAs(PluginCall call) {
        String path = call.getString("path");
        String name = call.getString("name");
        if (path == null || name == null) {
            call.reject("Falta el archivo o su nombre");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mimeType", "application/zip"))
            .putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(call, intent, "placeChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("No hay ninguna app para elegir dónde guardar");
        }
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.reject("cancelled", "CANCELLED");
            return;
        }
        new Thread(() -> {
            ContentResolver resolver = getContext().getContentResolver();
            try {
                File file = new File(Uri.parse(call.getString("path")).getPath());
                // «wt» vacía antes el archivo: al guardar encima de una copia mayor, quedaría la cola de la vieja.
                long copied;
                try (InputStream in = new FileInputStream(file); OutputStream out = resolver.openOutputStream(target, "wt")) {
                    if (out == null) throw new IOException("No se puede escribir ahí");
                    copied = copy(in, out);
                    out.flush();
                }
                if (copied != file.length()) throw new IOException("El archivo se ha quedado a medias");
                call.resolve();
            } catch (Exception e) {
                Log.e(TAG, "No se pudo guardar el archivo", e);
                // Un archivo a medias parecería una copia buena.
                try {
                    DocumentsContract.deleteDocument(resolver, target);
                } catch (Exception ignored) {
                    // El sitio elegido no deja borrar.
                }
                call.reject("No se pudo guardar el archivo: " + e.getMessage(), e);
            }
        }).start();
    }

    /**
     * Trae a la app el archivo elegido, para leerlo por posiciones (un archivo de Drive no lo permite). No va a la
     * caché: con el móvil casi lleno, Android la vacía aunque se esté leyendo de ella.
     */
    @PluginMethod
    public void bring(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) {
            call.reject("Falta el archivo");
            return;
        }
        new Thread(() -> {
            File dir = new File(getContext().getFilesDir(), PARTIAL_DIR);
            String name = System.currentTimeMillis() + ".zip";
            File out = new File(dir, name);
            try {
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("No se pudo crear la carpeta temporal");
                try (InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(uri)); OutputStream os = new FileOutputStream(out)) {
                    if (in == null) throw new IOException("No se puede leer el archivo");
                    copy(in, os);
                }
                JSObject data = new JSObject();
                data.put("path", PARTIAL_DIR + "/" + name);
                call.resolve(data);
            } catch (Exception e) {
                Log.e(TAG, "No se pudo traer la copia", e);
                if (!out.delete()) Log.w(TAG, "Queda un temporal: " + name);
                call.reject("No se pudo leer el archivo: " + e.getMessage(), e);
            }
        }).start();
    }

    /** Un trozo de un archivo de la app, en base64. La posición puede pasar de 2 GB. */
    @PluginMethod
    public void read(PluginCall call) {
        String path = call.getString("path");
        if (path == null) {
            call.reject("Falta el archivo");
            return;
        }
        long offset = call.getData().optLong("offset", 0);
        try (RandomAccessFile file = new RandomAccessFile(new File(Uri.parse(path).getPath()), "r")) {
            byte[] part = new byte[(int) Math.max(0, Math.min(call.getData().optLong("length", 0), file.length() - offset))];
            file.seek(offset);
            file.readFully(part);
            JSObject data = new JSObject();
            data.put("data", Base64.encodeToString(part, Base64.NO_WRAP));
            call.resolve(data);
        } catch (IOException e) {
            Log.e(TAG, "No se pudo leer el archivo", e);
            call.reject("No se pudo leer el archivo: " + e.getMessage(), e);
        }
    }

    private static long copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[256 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            total += n;
        }
        return total;
    }
}
