package com.trastealabs.dosier;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Lo compartido con lo que se abrió ya está guardado (o no se abrió con nada). */
    private static final String SHARE_DONE = "dosier.shareDone";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins propios de la app (deben registrarse antes de crear el puente).
        registerPlugin(ShareTargetPlugin.class);
        registerPlugin(DocumentScannerPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(BackupFilePlugin.class);
        // Si Android cierra la app y la vuelve a crear, le da otra vez el envío con el que se abrió: si ya se guardó
        // (o se abre desde «Recientes» un rato después), no se ofrece de nuevo.
        boolean fromRecents = getIntent() != null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        boolean done = savedInstanceState != null && savedInstanceState.getBoolean(SHARE_DONE);
        if (ShareTargetPlugin.isShare(getIntent()) && (done || (fromRecents && savedInstanceState == null))) {
            setIntent(new Intent(Intent.ACTION_MAIN));
        }
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        // Al guardar lo recibido, ShareTargetPlugin.clear() quita el envío.
        outState.putBoolean(SHARE_DONE, !ShareTargetPlugin.isShare(getIntent()));
    }
}
