package com.trastealabs.dosier;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * La primera página de un PDF, en pequeño, con el lector de PDF que ya trae Android (docs/decisiones/0019). De una en
 * una: cada página se pinta en memoria. Si el PDF tiene contraseña o está roto, falla y la app enseña su icono.
 */
@CapacitorPlugin(name = "PdfThumb")
public class PdfThumbPlugin extends Plugin {

    private static final int QUALITY = 80;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void firstPage(PluginCall call) {
        String path = call.getString("path");
        int size = call.getInt("size", 384);
        String file = path == null ? null : Uri.parse(path).getPath();
        if (file == null || size <= 0) {
            call.reject("Falta el archivo");
            return;
        }
        worker.execute(() -> {
            try {
                JSObject data = new JSObject();
                data.put("data", Base64.encodeToString(render(new File(file), size), Base64.NO_WRAP));
                call.resolve(data);
            } catch (IOException | RuntimeException | OutOfMemoryError e) {
                // Con contraseña (SecurityException), roto (IOException) o demasiado grande.
                call.reject("No se pudo pintar el PDF");
            }
        });
    }

    private static byte[] render(File file, int size) throws IOException {
        try (
            ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
            PdfRenderer pdf = new PdfRenderer(fd);
            PdfRenderer.Page page = pdf.openPage(0)
        ) {
            float scale = (float) size / Math.max(page.getWidth(), page.getHeight());
            int width = Math.max(1, Math.round(page.getWidth() * scale));
            int height = Math.max(1, Math.round(page.getHeight() * scale));
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            try {
                // El papel es blanco: el PDF solo pinta la tinta.
                bitmap.eraseColor(Color.WHITE);
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                if (!bitmap.compress(Bitmap.CompressFormat.JPEG, QUALITY, out)) throw new IOException("compress");
                return out.toByteArray();
            } finally {
                bitmap.recycle();
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
    }
}
