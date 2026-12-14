package com.akordim.msg

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import android.media.AudioAttributes
import android.media.RingtoneManager
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(
                this,
                FirebaseOptions.Builder()
                    .setApplicationId(BuildConfig.FB_APP)
                    .setApiKey(BuildConfig.FB_KEY)
                    .setProjectId("danny1221-c1a99")
                    .setGcmSenderId("27013984076")
                    .build()
            )
        }
        channels(this)
    }

    companion object {
        const val CH_FULL = "msg_full_v1"
        const val CH_NORM = "msg_v1"
        const val SITE = "https://dannybd20-hue.github.io/akordim/msg.html"

        fun prefs(c: Context): SharedPreferences = c.getSharedPreferences("msg", Context.MODE_PRIVATE)

        fun channels(c: Context) {
            val nm = c.getSystemService(NotificationManager::class.java)
            val snd = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val aa = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val full = NotificationChannel(CH_FULL, "הודעות חדשות (מסך מלא)", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "הודעה חדשה קופצת על כל המסך, גם כשהטלפון נעול"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 400, 200, 400, 200, 400)
                setSound(snd, aa)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
            }
            val norm = NotificationChannel(CH_NORM, "הודעות חדשות", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "באנר רגיל עם צליל"
                enableVibration(true)
                setSound(snd, aa)
            }
            nm.createNotificationChannel(full)
            nm.createNotificationChannel(norm)
        }
    }
}
