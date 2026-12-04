package com.trastealabs.dosier;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * El actualizador de Android (encargo 004, decisión 0017, copiado de Cuaderno): baja la versión que la app ha elegido
 * en GitHub, la comprueba ({@link ApkCheck}) y se la pasa al instalador del sistema con una sesión de
 * {@link PackageInstaller}. La primera vez Android pide permitir «instalar apps desconocidas» para Dosier: se abre esa
 * pantalla y, al volver, se pulsa otra vez. Qué versión se ofrece lo decide la app ({@code src/update/}); aquí solo se
 * baja, se comprueba y se instala.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {
    static final String ACTION_INSTALL_STATUS = "com.trastealabs.dosier.update.INSTALL_STATUS";
    private static volatile UpdaterPlugin current;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        current = this;
        // Lo bajado en otra vez (ya instalado o a medias) sobra: la fase vive solo en memoria y al abrir se empieza de cero.
        worker.execute(() -> {
            File[] old = new File(getContext().getCacheDir(), "update").listFiles();
            if (old != null) for (File f : old) f.delete();
        });
    }

    @PluginMethod
    public void info(PluginCall call) {
        Context ctx = getContext();
        JSObject out = new JSObject();
        out.put("packageName", ctx.getPackageName());
        out.put("versionName", BuildConfig.VERSION_NAME);
        out.put("versionCode", BuildConfig.VERSION_CODE);
        out.put("canInstall", canInstall(ctx.getPackageManager()));
        call.resolve(out);
    }

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url", "");
        final String sha256 = call.getString("sha256", "");
        final String versionName = call.getString("versionName", "");
        final long size = call.getLong("size", 0L);
        if (url == null || !(url.startsWith("https://") || (isDev() && url.startsWith("http://localhost:")))) {
            call.reject("La dirección del fichero no es de fiar", "download");
            return;
        }
        worker.execute(() -> {
            File dir = new File(getContext().getCacheDir(), "update");
            File apk = new File(dir, "dosier-" +versionName.replaceAll("[^0-9A-Za-z.-]", "") + ".apk");
            // Cualquier fallo, también uno inesperado, borra lo bajado y contesta: la app no se queda «bajando».
            try {
                // Solo una versión bajada a la vez: lo de antes sobra.
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) f.delete();
                dir.mkdirs();
                String fileSha;
                try {
                    fileSha = fetch(url, apk, size);
                } catch (IOException e) {
                    apk.delete();
                    call.reject("No se ha podido bajar entera", "download");
                    return;
                }
                String problem = ApkCheck.check(fileSha, sha256, versionName, inspect(apk), getContext().getPackageName(),
                    installedSigners(), isDev() ? "" : BuildConfig.UPDATE_CERT_SHA256);
                if (problem != null) {
                    apk.delete();
                    call.reject("El fichero bajado no es el que tenía que ser", problem);
                    return;
                }
                JSObject out = new JSObject();
                out.put("path", apk.getAbsolutePath());
                call.resolve(out);
            } catch (Throwable t) {
                apk.delete();
                call.reject("El fichero bajado no se ha podido comprobar", "unreadable");
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        final File apk = new File(call.getString("path", ""));
        final Context ctx = getContext();
        File dir = new File(ctx.getCacheDir(), "update");
        if (!apk.isFile() || !dir.equals(apk.getParentFile())) {
            call.reject("No está el fichero", "install");
            return;
        }
        PackageManager pm = ctx.getPackageManager();
        if (!canInstall(pm)) {
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(settings);
            } catch (RuntimeException ignored) {
                // Sin esa pantalla, la app lo explica igual.
            }
            call.resolve(result(false, true));
            return;
        }
        worker.execute(() -> {
            PackageInstaller installer = pm.getPackageInstaller();
            int id = -1;
            try {
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(ctx.getPackageName());
                params.setSize(apk.length());
                id = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(id)) {
                    try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("base.apk", 0, apk.length())) {
                        copy(in, out, null, 0);
                        session.fsync(out);
                    }
                    Intent callback = new Intent(ctx, UpdateInstallReceiver.class).setAction(ACTION_INSTALL_STATUS);
                    // Mutable: el instalador añade el estado y, si hace falta, la confirmación.
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    PendingIntent pending = PendingIntent.getBroadcast(ctx, id, callback, flags);
                    session.commit(pending.getIntentSender());
                }
                call.resolve(result(true, false));
            } catch (IOException | RuntimeException e) {
                if (id >= 0) {
                    try {
                        installer.abandonSession(id);
                    } catch (RuntimeException ignored) {
                        // Ya no estaba.
                    }
                }
                call.reject("Android no ha podido instalarla", "install");
            }
        });
    }

    /** Lo que avisa el instalador al acabar sin instalar: cancelado o fallo. */
    static void reportInstall(String status) {
        UpdaterPlugin plugin = current;
        if (plugin == null) return;
        JSObject data = new JSObject();
        data.put("status", status);
        plugin.notifyListeners("installStatus", data);
    }

    private static JSObject result(boolean started, boolean needsPermission) {
        JSObject out = new JSObject();
        out.put("started", started);
        out.put("needsPermission", needsPermission);
        return out;
    }

    private boolean isDev() {
        return getContext().getPackageName().endsWith(".debug");
    }

    /** Lo baja a {@code dest} (siguiendo la redirección de GitHub) y devuelve su SHA-256 en hexadecimal. */
    private String fetch(String target, File dest, long expectedSize) throws IOException {
        File part = new File(dest.getPath() + ".part");
        HttpURLConnection conn = null;
        try {
            URL url = new URL(target);
            for (int hops = 0; ; hops++) {
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(20_000);
                conn.setReadTimeout(30_000);
                conn.setInstanceFollowRedirects(false);
                conn.setRequestProperty("User-Agent", "Dosier/" + BuildConfig.VERSION_NAME);
                int code = conn.getResponseCode();
                if (code >= 300 && code < 400 && hops < 5) {
                    String next = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (next == null) throw new IOException("Redirección sin destino");
                    url = new URL(url, next);
                    // Solo a https (o al servidor de desarrollo en «Dosier (pruebas)»).
                    if (!"https".equals(url.getProtocol()) && !(isDev() && "localhost".equals(url.getHost()))) throw new IOException("Redirección insegura");
                    continue;
                }
                if (code != 200) throw new IOException("GitHub respondió " + code);
                break;
            }
            long total = conn.getContentLengthLong() > 0 ? conn.getContentLengthLong() : Math.max(expectedSize, 0);
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long done;
            try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                done = copy(in, out, digest, total);
            }
            if (total > 0 && done != total) throw new IOException("Llegaron " + done + " de " + total + " bytes");
            if (dest.exists()) dest.delete();
            if (!part.renameTo(dest)) throw new IOException("No se pudo guardar el fichero");
            return hex(digest.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        } finally {
            if (conn != null) conn.disconnect();
            part.delete();
        }
    }

    private long copy(InputStream in, OutputStream out, MessageDigest digest, long total) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        long done = 0;
        long reported = -1;
        int read;
        while ((read = in.read(buffer)) >= 0) {
            out.write(buffer, 0, read);
            if (digest != null) digest.update(buffer, 0, read);
            done += read;
            // Cada ~1 % (o cada 256 KB si no se sabe el total): no repintar por cada trozo.
            long step = total > 0 ? Math.max(total / 100, 1) : 256 * 1024;
            if (digest != null && done - reported >= step) {
                reported = done;
                JSObject p = new JSObject();
                p.put("done", done);
                p.put("total", total);
                notifyListeners("progress", p);
            }
        }
        return done;
    }

    private ApkCheck.Facts inspect(File apk) {
        PackageManager pm = getContext().getPackageManager();
        PackageInfo info = Build.VERSION.SDK_INT >= 33
            ? pm.getPackageArchiveInfo(apk.getPath(), PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES))
            : pm.getPackageArchiveInfo(apk.getPath(), signingFlag());
        if (info == null) return null;
        // «Dosier (pruebas)» lleva «-dev» detrás de la compilación (build.gradle): se compara sin él.
        String version = isDev() && info.versionName != null ? info.versionName.replaceFirst("-dev$", "") : info.versionName;
        return new ApkCheck.Facts(info.packageName, version, signersOf(info));
    }

    private Set<String> installedSigners() {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            PackageInfo info = Build.VERSION.SDK_INT >= 33
                ? pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES))
                : pm.getPackageInfo(pkg, signingFlag());
            return signersOf(info);
        } catch (PackageManager.NameNotFoundException e) {
            return new HashSet<>();
        }
    }

    /**
     * El permiso de «instalar apps desconocidas» de cada app llega con Android 8 (API 26). En Android 7 (minSdk 24) no
     * existe esa llamada: allí lo decide el ajuste general «Orígenes desconocidos», y el instalador lo pide él mismo.
     */
    private static boolean canInstall(PackageManager pm) {
        return Build.VERSION.SDK_INT < 26 || pm.canRequestPackageInstalls();
    }

    /** Android 7 y 8 aún no tienen {@code GET_SIGNING_CERTIFICATES} (API 28): ahí, las firmas de siempre. */
    @SuppressWarnings("deprecation")
    private static int signingFlag() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    @SuppressWarnings("deprecation")
    private static Set<String> signersOf(PackageInfo info) {
        Set<String> out = new HashSet<>();
        Signature[] certs;
        if (Build.VERSION.SDK_INT >= 28) {
            if (info.signingInfo == null) return out;
            certs = info.signingInfo.getApkContentsSigners();
        } else {
            certs = info.signatures;
        }
        if (certs == null) return out;
        for (Signature s : certs) {
            try {
                out.add(hex(MessageDigest.getInstance("SHA-256").digest(s.toByteArray())));
            } catch (NoSuchAlgorithmException ignored) {
                // SHA-256 siempre está.
            }
        }
        return out;
    }

    static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(String.format(Locale.ROOT, "%02x", b));
        return sb.toString();
    }
}
