package fr.dupressoir.zominuteur;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Déclenché par AlarmManager à la fin du repos. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Alarm.ring(context, intent != null ? intent.getStringExtra("label") : null);
    }
}
