package fr.dupressoir.zominuteur;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Reçoit les liens envoyés par Zone Optimale :
 *   zominuteur://timer?action=start&sec=210&label=Repos&via=clock   → minuteur de l'appli Horloge
 *   zominuteur://timer?action=start&sec=210&label=Repos&via=alarm   → alarme de ZO Minuteur
 *   zominuteur://timer?action=cancel
 * Règle l'alarme puis se ferme tout de suite pour te rendre l'appli.
 */
public class TimerActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            Uri u = getIntent() != null ? getIntent().getData() : null;
            if (u != null) {
                String action = u.getQueryParameter("action");
                if ("cancel".equals(action)) {
                    Alarm.cancel(this);
                } else {
                    int sec = 0;
                    try { sec = Integer.parseInt(u.getQueryParameter("sec")); } catch (Exception ignored) { }
                    if (sec > 0 && sec <= 3600) {
                        String label = u.getQueryParameter("label");
                        String t = (sec / 60) + ":" + String.format("%02d", sec % 60);
                        if (!"alarm".equals(u.getQueryParameter("via")) && Alarm.clockTimer(this, sec, label)) {
                            Toast.makeText(getApplicationContext(), "Minuteur de l'Horloge : " + t, Toast.LENGTH_SHORT).show();
                        } else {
                            Alarm.schedule(this, sec, label);
                            Toast.makeText(getApplicationContext(), "Alarme dans " + t, Toast.LENGTH_SHORT).show();
                        }
                    }
                }
            }
        } catch (Exception ignored) { }
        finish();
        overridePendingTransition(0, 0);
    }
}
