package fr.dupressoir.zominuteur;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.AlarmClock;

/** Alarme de fin de repos : programmée avec AlarmManager, elle sonne au volume « alarme » même si une autre appli joue du son. */
final class Alarm {
    static final String APP_URL = "https://dupressoir-nicolas.github.io/zone-optimale/#muscu";
    private static final String CHANNEL = "fin_repos_alarme_1";
    private static final int NOTIF_ID = 42;
    private static final int REQ_FIRE = 1, REQ_SHOW = 2, REQ_OPEN = 3, REQ_STOP = 4;

    private Alarm() { }

    private static PendingIntent firePI(Context c, String label) {
        Intent i = new Intent(c, AlarmReceiver.class);
        if (label != null) i.putExtra("label", label);
        return PendingIntent.getBroadcast(c, REQ_FIRE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openAppPI(Context c) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, REQ_OPEN, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Programme l'alarme dans sec secondes (remplace celle en cours). */
    static void schedule(Context c, int sec, String label) {
        stopRinging(c);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        long at = System.currentTimeMillis() + sec * 1000L;
        PendingIntent fire = firePI(c, label);
        PendingIntent show = PendingIntent.getActivity(c, REQ_SHOW, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), fire);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
        }
        prefs(c).edit().putLong("end", at).putString("label", label).apply();
    }

    /** Annule l'alarme programmée et coupe la sonnerie. */
    static void cancel(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        am.cancel(firePI(c, null));
        prefs(c).edit().remove("end").apply();
        stopRinging(c);
    }

    static long endsAt(Context c) {
        return prefs(c).getLong("end", 0);
    }

    static void stopRinging(Context c) {
        c.getSystemService(NotificationManager.class).cancel(NOTIF_ID);
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("alarme", Context.MODE_PRIVATE);
    }

    static void ensureChannel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Fin du repos", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Sonne à la fin de chaque temps de repos lancé depuis Zone Optimale");
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        ch.setSound(sound, new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[]{0, 600, 300, 600, 300, 600});
        ch.setBypassDnd(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    /** Fait sonner l'alarme : notification qui répète la sonnerie jusqu'à ce que tu la touches (1 min maximum). */
    static void ring(Context c, String label) {
        ensureChannel(c);
        prefs(c).edit().remove("end").apply();
        PendingIntent stop = PendingIntent.getBroadcast(c, REQ_STOP, new Intent(c, StopReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Repos terminé")
                .setContentText(label != null && !label.isEmpty() ? label : "Série suivante")
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setTimeoutAfter(60_000)
                .setContentIntent(openAppPI(c))
                .addAction(new Notification.Action.Builder((Icon) null, "Arrêter", stop).build());
        Notification n = b.build();
        n.flags |= Notification.FLAG_INSISTENT;
        c.getSystemService(NotificationManager.class).notify(NOTIF_ID, n);
    }

    /** Démarre le minuteur de l'appli Horloge du téléphone (Horloge → Minuteur). Renvoie false si aucune Horloge ne l'accepte. */
    static boolean clockTimer(Activity a, int sec, String label) {
        Intent i = new Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH, sec)
                .putExtra(AlarmClock.EXTRA_MESSAGE, label != null && !label.isEmpty() ? label : "Repos")
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        try {
            a.startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean canNotify(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (!nm.areNotificationsEnabled()) return false;
        ensureChannel(c);
        NotificationChannel ch = nm.getNotificationChannel(CHANNEL);
        return ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static boolean canExact(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        return c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
}
