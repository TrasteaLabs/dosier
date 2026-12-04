package com.trastealabs.dosier;

import android.app.Activity;
import android.net.Uri;
import android.util.Log;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanner;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Escáner de documentos de Google (ML Kit): recorta, endereza y junta las páginas en un
 * PDF. Funciona sin conexión y dentro de Google Play Services, así que la app no necesita
 * permiso de internet ni de cámara. Ver docs/decisiones/0009-modulo-documentos.md.
 */
@CapacitorPlugin(name = "DocumentScanner")
public class DocumentScannerPlugin extends Plugin {

    private static final String TAG = "DocumentScanner";

    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;

    @Override
    public void load() {
        // Debe registrarse al crear la actividad, antes de que arranque.
        launcher = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {
            PluginCall call = pending;
            pending = null;
            if (call == null) return;
            if (result.getResultCode() != Activity.RESULT_OK) {
                call.reject("cancelled", "CANCELLED");
                return;
            }
            GmsDocumentScanningResult scan = GmsDocumentScanningResult.fromActivityResultIntent(result.getData());
            if (scan == null || scan.getPdf() == null) {
                call.reject("El escáner no devolvió ningún PDF");
                return;
            }
            File out = copyToCache(scan.getPdf().getUri());
            if (out == null) {
                call.reject("No se pudo guardar el escaneo");
                return;
            }
            JSObject data = new JSObject();
            data.put("path", Uri.fromFile(out).toString());
            data.put("name", out.getName());
            data.put("size", out.length());
            data.put("pageCount", scan.getPdf().getPageCount());
            call.resolve(data);
        });
    }

    @PluginMethod
    public void scan(PluginCall call) {
        if (pending != null) {
            call.reject("Ya hay un escaneo en marcha");
            return;
        }
        GmsDocumentScannerOptions options = new GmsDocumentScannerOptions.Builder()
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .setGalleryImportAllowed(true)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_PDF)
            .build();
        GmsDocumentScanner scanner = GmsDocumentScanning.getClient(options);
        pending = call;
        scanner
            .getStartScanIntent(getActivity())
            .addOnSuccessListener(sender -> launcher.launch(new IntentSenderRequest.Builder(sender).build()))
            .addOnFailureListener(e -> {
                Log.e(TAG, "No se pudo abrir el escáner", e);
                pending = null;
                call.reject("No se pudo abrir el escáner: " + e.getMessage(), "UNAVAILABLE");
            });
    }

    /** El PDF del escáner es temporal: se copia a la caché de la app con un nombre propio. */
    private File copyToCache(Uri uri) {
        File dir = new File(getContext().getCacheDir(), "scans");
        if (!dir.exists() && !dir.mkdirs()) return null;
        File out = new File(dir, "escaneo-" + System.currentTimeMillis() + ".pdf");
        try (InputStream in = getContext().getContentResolver().openInputStream(uri); OutputStream os = new FileOutputStream(out)) {
            if (in == null) return null;
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
        } catch (Exception e) {
            Log.e(TAG, "No se pudo copiar el escaneo", e);
            return null;
        }
        return out;
    }
}
