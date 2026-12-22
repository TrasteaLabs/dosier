package com.trastealabs.dosier;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.RequiresApi;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

/**
 * Las fotos HEIC (las de muchos móviles) no se pueden ver dentro de la app: el WebView de Android no las pinta. Se
 * convierten a JPEG al recibirlas, ya giradas como toca.
 */
final class HeicConverter {

    private static final int QUALITY = 92;

    private HeicConverter() {}

    static boolean isHeic(String name, String mimeType) {
        String mime = mimeType == null ? "" : mimeType.toLowerCase(Locale.ROOT);
        String n = name == null ? "" : name.toLowerCase(Locale.ROOT);
        return mime.startsWith("image/heic") || mime.startsWith("image/heif") || n.endsWith(".heic") || n.endsWith(".heif");
    }

    /** «IMG_1.HEIC» → «IMG_1.jpg». */
    static String jpegName(String name) {
        return name.replaceAll("(?i)\\.hei[cf]$", "") + ".jpg";
    }

    /** Escribe en `out` la foto como JPEG. false si no se pudo (se guarda entonces la original). */
    static boolean convert(Context context, Uri uri, File out) {
        if (Build.VERSION.SDK_INT < 28) return false;
        // Una foto enorme puede no caber en memoria: se reintenta a la mitad.
        for (int sample = 1; sample <= 4; sample *= 2) {
            try {
                write(decode(context, uri, sample), out);
                return true;
            } catch (OutOfMemoryError e) {
                Log.w("HeicConverter", "No cabe en memoria a 1/" + sample);
            } catch (IOException | RuntimeException e) {
                Log.e("HeicConverter", "No se pudo convertir la foto", e);
                break;
            }
        }
        out.delete();
        return false;
    }

    @RequiresApi(28)
    private static Bitmap decode(Context context, Uri uri, int sample) throws IOException {
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.getContentResolver(), uri), (decoder, info, source) -> {
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            decoder.setTargetSampleSize(sample);
        });
    }

    private static void write(Bitmap bitmap, File out) throws IOException {
        try (OutputStream os = new FileOutputStream(out)) {
            if (!bitmap.compress(Bitmap.CompressFormat.JPEG, QUALITY, os)) throw new IOException("compress");
        } finally {
            bitmap.recycle();
        }
    }
}
