package fr.dupressoir.zominuteur;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Écran de ZO Minuteur : état, test de l'alarme et raccourcis vers les réglages du téléphone. */
public class MainActivity extends Activity {
    private TextView status;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        }
        Alarm.ensureChannel(this);

        int pad = dp(20);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(pad, pad * 2, pad, pad);
        col.setBackgroundColor(Color.WHITE);

        TextView title = text("ZO Minuteur", 30, true);
        col.addView(title);
        col.addView(text("Le pont entre Zone Optimale et ton téléphone : à chaque « Fait », il démarre le minuteur de ton Horloge (ou sa propre alarme si tu préfères). Ça sonne même quand tu es sur Instagram ou que ta musique tourne.", 16, false));

        status = text("", 16, true);
        status.setPadding(0, dp(16), 0, dp(8));
        col.addView(status);

        col.addView(button("Tester le minuteur de l'Horloge (10 s)", () -> {
            if (!Alarm.clockTimer(this, 10, "Test Zone Optimale")) {
                status.setText("⚠ Ton Horloge n'accepte pas les minuteurs d'autres applis. Choisis « Alarme ZO Minuteur » dans Zone Optimale.");
            }
        }));
        col.addView(button("Tester l'alarme ZO Minuteur (5 s)", () -> { Alarm.schedule(this, 5, "Test de ZO Minuteur"); refresh(); }));
        col.addView(button("Arrêter l'alarme", () -> { Alarm.cancel(this); refresh(); }));
        col.addView(button("Autoriser les notifications", () -> {
            Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            startActivity(i);
        }));
        col.addView(button("Réglages de l'appli (batterie, lancement)", () -> {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        }));
        col.addView(button("Ouvrir Zone Optimale", () -> {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Alarm.APP_URL)));
        }));

        TextView help = text("Dans Zone Optimale : onglet Muscu → Réglages muscu → coche « Alarme de repos avec ZO Minuteur » et choisis « Minuteur de l'Horloge ». Ensuite, chaque « Fait » démarre le minuteur tout seul. Tu n'as rien à faire dans cette appli.", 14, false);
        help.setPadding(0, dp(16), 0, 0);
        col.addView(help);

        ScrollView sv = new ScrollView(this);
        sv.addView(col);
        setContentView(sv);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
    }

    private void refresh() {
        StringBuilder s = new StringBuilder();
        if (!Alarm.canNotify(this)) s.append("⚠ Les notifications sont coupées : l'alarme ne pourra pas sonner. Touche « Autoriser les notifications ».\n");
        if (!Alarm.canExact(this)) s.append("⚠ Les alarmes exactes sont refusées : autorise-les dans les réglages de l'appli.\n");
        long end = Alarm.endsAt(this);
        long left = (end - System.currentTimeMillis()) / 1000;
        if (left > 0) s.append("Alarme programmée dans ").append(left / 60).append(" min ").append(left % 60).append(" s.");
        else if (s.length() == 0) s.append("✓ Prêt. Aucune alarme en cours.");
        status.setText(s.toString().trim());
    }

    private TextView text(String t, int sp, boolean bold) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextColor(Color.rgb(27, 31, 36));
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setPadding(0, 0, 0, dp(8));
        return v;
    }

    private Button button(String t, Runnable r) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setOnClickListener(v -> r.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        b.setLayoutParams(lp);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
