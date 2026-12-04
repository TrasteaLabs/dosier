package com.trastealabs.dosier;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

/**
 * El instalador de Android avisa aquí (encargo 004): si pide confirmación, se abre la suya (la app está delante: acaban de
 * pulsar «Instalar»); si acaba bien, Android reinicia la app ya actualizada; si la cancelan, la app vuelve a
 * «Instalar»; si falla, lo dice.
 */
public class UpdateInstallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!UpdaterPlugin.ACTION_INSTALL_STATUS.equals(intent.getAction())) return;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : legacyIntent(intent);
            if (confirm == null) {
                UpdaterPlugin.reportInstall("aborted");
                return;
            }
            try {
                context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (RuntimeException e) {
                UpdaterPlugin.reportInstall("aborted");
            }
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            UpdaterPlugin.reportInstall("aborted");
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            UpdaterPlugin.reportInstall("failed");
        }
    }

    @SuppressWarnings("deprecation")
    private static Intent legacyIntent(Intent intent) {
        return intent.getParcelableExtra(Intent.EXTRA_INTENT);
    }
}
