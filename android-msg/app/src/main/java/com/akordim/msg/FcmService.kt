package com.akordim.msg

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class FcmService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        App.prefs(this).edit().putString("token", token).apply()
        MainActivity.instance?.sendToken(token)
    }

    override fun onMessageReceived(msg: RemoteMessage) {
        val d = msg.data
        val chat = d["c"] ?: return
        val title = d["t"] ?: "הודעה חדשה"
        val body = d["b"] ?: ""
        val main = MainActivity.instance
        if (main != null && main.isVisibleNow) {
            main.ping()
            return
        }
        show(this, chat, title, body)
    }

    companion object {
        fun show(c: Context, chat: String, title: String, body: String) {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) return

            val fs = App.prefs(c).getBoolean("fs", true)
            val nid = chat.hashCode()
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

            val open = Intent(c, MainActivity::class.java)
                .putExtra("chat", chat)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            val openPi = PendingIntent.getActivity(c, nid, open, flags)

            val b = NotificationCompat.Builder(c, if (fs) App.CH_FULL else App.CH_NORM)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFFEC742F.toInt())
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setContentIntent(openPi)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setDefaults(NotificationCompat.DEFAULT_ALL)

            if (fs) {
                val full = Intent(c, IncomingActivity::class.java)
                    .putExtra("chat", chat).putExtra("title", title).putExtra("body", body).putExtra("nid", nid)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                val fullPi = PendingIntent.getActivity(c, nid + 1, full, flags)
                b.setFullScreenIntent(fullPi, true)
            }
            try {
                NotificationManagerCompat.from(c).notify(nid, b.build())
            } catch (_: SecurityException) {
            }
            // עם הרשאת "הצגה מעל אפליקציות אחרות" המסך הכתום קופץ גם כשמשתמשים בטלפון באפליקציה אחרת
            if (fs && android.provider.Settings.canDrawOverlays(c)) {
                try {
                    c.startActivity(Intent(c, IncomingActivity::class.java)
                        .putExtra("chat", chat).putExtra("title", title).putExtra("body", body).putExtra("nid", nid)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
                } catch (_: Exception) {
                }
            }
        }
    }
}
