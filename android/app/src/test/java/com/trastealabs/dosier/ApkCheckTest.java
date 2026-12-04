package com.trastealabs.dosier;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.util.Collections;
import java.util.Set;

import org.junit.Test;

/** Las comprobaciones antes de instalar una versión bajada (encargo 004, como en Cuaderno). */
public class ApkCheckTest {
    private static final String PKG = "com.trastealabs.dosier";
    private static final String SHA = "ab".repeat(32);
    private static final String MINE = "11".repeat(32);
    private static final String OTHER = "22".repeat(32);
    private static final Set<String> ME = Collections.singleton(MINE);

    private static ApkCheck.Facts facts(String pkg, String version, String signer) {
        return new ApkCheck.Facts(pkg, version, Collections.singleton(signer));
    }

    @Test
    public void todoBienSeInstala() {
        assertNull(ApkCheck.check(SHA, SHA.toUpperCase(), "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, ME, MINE));
        assertNull(ApkCheck.check(SHA, SHA, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, ME, ""));
    }

    @Test
    public void otroSha256SinSha256() {
        assertEquals("digest", ApkCheck.check("cd".repeat(32), SHA, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, ME, MINE));
        assertEquals("digest", ApkCheck.check(SHA, "", "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, ME, MINE));
        assertEquals("digest", ApkCheck.check(SHA, null, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, ME, MINE));
    }

    @Test
    public void otraFirmaOtraAppOtraVersion() {
        assertEquals("signature", ApkCheck.check(SHA, SHA, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", OTHER), PKG, ME, ""));
        // Firmada como la instalada, pero no con la clave de firma.sha256.
        assertEquals("signature", ApkCheck.check(SHA, SHA, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, ME, OTHER));
        assertEquals("signature", ApkCheck.check(SHA, SHA, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.3", MINE), PKG, Collections.emptySet(), ""));
        assertEquals("package", ApkCheck.check(SHA, SHA, "2.18.0-beta.3", facts("com.otra.app", "2.18.0-beta.3", MINE), PKG, ME, ""));
        assertEquals("version", ApkCheck.check(SHA, SHA, "2.18.0-beta.3", facts(PKG, "2.18.0-beta.2", MINE), PKG, ME, ""));
        assertEquals("unreadable", ApkCheck.check(SHA, SHA, "2.18.0-beta.3", null, PKG, ME, ""));
    }
}
