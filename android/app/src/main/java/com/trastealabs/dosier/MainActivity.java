package com.trastealabs.dosier;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** El envío de otra app que aún no se ha guardado. */
    private static final String SHARE = "dosier.share";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins propios de la app (deben registrarse antes de crear el puente).
        registerPlugin(ShareTargetPlugin.class);
        registerPlugin(DocumentScannerPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(BackupFilePlugin.class);
        registerPlugin(PdfThumbPlugin.class);
        // Si Android cierra la app y la vuelve a crear, le da otra vez el envío con el que se abrió, no el último: se
        // ofrece el que quedara sin guardar, y ninguno si ya se guardó o si se abre desde «Recientes» un rato después.
        Intent intent = getIntent();
        if (savedInstanceState != null) {
            Intent pending = savedShare(savedInstanceState);
            boolean offer = pending != null && !ShareTargetPlugin.isDone(this, pending);
            if (offer) setIntent(pending);
            else if (ShareTargetPlugin.isShare(intent)) setIntent(new Intent(Intent.ACTION_MAIN));
        } else if (ShareTargetPlugin.isShare(intent) && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            setIntent(new Intent(Intent.ACTION_MAIN));
        }
        super.onCreate(savedInstanceState);
    }

    @SuppressWarnings("deprecation")
    private static Intent savedShare(Bundle state) {
        return state.getParcelable(SHARE);
    }

    @Override
    public void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        // Al guardar lo recibido, ShareTargetPlugin.clear() quita el envío.
        if (ShareTargetPlugin.isShare(getIntent())) outState.putParcelable(SHARE, getIntent());
    }
}
