package com.trastealabs.dosier;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins propios de la app (deben registrarse antes de crear el puente).
        registerPlugin(ShareTargetPlugin.class);
        registerPlugin(DocumentScannerPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(BackupFilePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
