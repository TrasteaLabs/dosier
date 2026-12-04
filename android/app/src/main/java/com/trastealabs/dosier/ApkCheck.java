package com.trastealabs.dosier;

import java.util.Locale;
import java.util.Set;

/**
 * Las comprobaciones antes de instalar una versión bajada (como en Cuaderno y Tiempo), sin Android para poder probarlas: el
 * fichero cuadra con el SHA-256 que da GitHub, es de esta app, trae la compilación anunciada y lo firmó la misma clave
 * que la app instalada; en la de la familia, además, la de {@code firma.sha256}. Null si todo está bien; si no, el
 * código del problema que entiende la app ({@code src/native/updater.ts}).
 */
final class ApkCheck {
    private ApkCheck() {}

    /** Lo que Android dice de un APK: paquete, nombre de versión y huellas SHA-256 de sus certificados. */
    static final class Facts {
        final String packageName;
        final String versionName;
        final Set<String> signers;

        Facts(String packageName, String versionName, Set<String> signers) {
            this.packageName = packageName;
            this.versionName = versionName;
            this.signers = signers;
        }
    }

    /**
     * @param expectedCert la huella de {@code firma.sha256}; vacía en «Dosier (pruebas)», que se firma con la clave de
     *                     depuración y solo se compara con la instalada.
     */
    static String check(String fileSha256, String expectedSha256, String expectedVersion, Facts facts,
                        String packageName, Set<String> installedSigners, String expectedCert) {
        if (expectedSha256 == null || expectedSha256.isEmpty() || !expectedSha256.equalsIgnoreCase(fileSha256)) return "digest";
        if (facts == null) return "unreadable";
        if (!packageName.equals(facts.packageName)) return "package";
        if (facts.signers.isEmpty() || installedSigners.isEmpty() || !facts.signers.equals(installedSigners)) return "signature";
        if (expectedCert != null && !expectedCert.isEmpty() && !facts.signers.contains(expectedCert.toLowerCase(Locale.ROOT))) return "signature";
        if (expectedVersion == null || !expectedVersion.equals(facts.versionName)) return "version";
        return null;
    }
}
