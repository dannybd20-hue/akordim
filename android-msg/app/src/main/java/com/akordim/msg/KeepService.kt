package com.akordim.msg

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

// סמל קבוע בשורה העליונה (כמו ביחפ"צ): מראה שהאפליקציה מחוברת, ועוזר שאנדרואיד לא יסגור אותה ברקע
class KeepService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!App.prefs(this).getBoolean("keep", true)) { stopSelf(); return START_NOT_STICKY }
        val nm = getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(NotificationChannel(CH, "סמל קבוע (מחובר)", NotificationManager.IMPORTANCE_LOW).apply {
                description = "הסמל בשורה העליונה שמראה שהאפליקציה מחוברת"
                setShowBadge(false)
            })
        val open = PendingIntent.getActivity(this, 9, Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_stat)
            .setColor(0xFFEC742F.toInt())
            .setContentTitle("הודעות")
            .setContentText("מחובר · התראות פעילות")
            .setContentIntent(open)
            .setOngoing(true)
            .setShowWhen(false)
            .build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(ID, n)
        } catch (_: Exception) { stopSelf() }
        return START_STICKY
    }

    companion object {
        const val CH = "keep_v1"
        const val ID = 9
        fun start(c: Context) {
            if (!App.prefs(c).getBoolean("keep", true)) return
            try { c.startForegroundService(Intent(c, KeepService::class.java)) } catch (_: Exception) {}
        }
        fun stop(c: Context) { c.stopService(Intent(c, KeepService::class.java)) }
    }
}

// אחרי הפעלה מחדש של הטלפון: הסמל חוזר לבד
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) KeepService.start(c)
    }
}
