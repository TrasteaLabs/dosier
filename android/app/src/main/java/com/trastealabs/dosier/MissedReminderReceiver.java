package com.trastealabs.dosier;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import com.capacitorjs.plugins.localnotifications.LocalNotification;
import com.capacitorjs.plugins.localnotifications.LocalNotificationManager;
import com.capacitorjs.plugins.localnotifications.NotificationStorage;
import com.getcapacitor.CapConfig;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * El aviso de hoy que se perdió con el móvil apagado (encargo 005). Al arrancar, el plugin da por salido todo aviso
 * cuya hora ya pasó y no lo enseña. Aquí se enseña el de hoy: su identificador es el día (20261218, ver
 * core/reminders.ts). Uno ya tocado o descartado no está guardado, así que no se repite; los de días anteriores,
 * tampoco salen: su texto («vence hoy») ya no sería verdad.
 */
public class MissedReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        try {
            NotificationStorage storage = new NotificationStorage(context);
            String today = new SimpleDateFormat("yyyyMMdd", Locale.ROOT).format(new Date());
            LocalNotification reminder = storage.getSavedNotification(today);
            // Si aún no es su hora, ya lo ha vuelto a poner el plugin.
            if (reminder == null || !reminder.isTriggered()) return;
            List<LocalNotification> list = new ArrayList<>();
            list.add(reminder);
            // Con la hora ya pasada, el plugin lo enseña en el acto.
            new LocalNotificationManager(storage, null, context, CapConfig.loadDefault(context)).schedule(null, list);
        } catch (RuntimeException e) {
            Log.e("MissedReminder", "No se pudo enseñar el aviso de hoy", e);
        }
    }
}
