package com.akordim.msg

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.RemoteInput

// "השב" בתוך ההתראה: שולח את התשובה ומעדכן את ההתראה
class ReplyReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val text = RemoteInput.getResultsFromIntent(i)?.getCharSequence("reply")?.toString()?.trim() ?: return
        val chat = i.getStringExtra("chat") ?: return
        val nid = i.getIntExtra("nid", 0)
        if (text.isEmpty()) return
        val pending = goAsync()
        Api.send(c, chat, text) { ok ->
            try {
                if (ok) NotificationManagerCompat.from(c).cancel(nid)
                else {
                    val n = NotificationCompat.Builder(c, App.CH_NORM)
                        .setSmallIcon(R.drawable.ic_stat).setColor(0xFFEC742F.toInt())
                        .setContentTitle("התשובה לא נשלחה").setContentText("פותחים את האפליקציה ושולחים משם")
                        .setAutoCancel(true).build()
                    NotificationManagerCompat.from(c).notify(nid, n)
                }
                Toast.makeText(c, if (ok) "נשלח ✓" else "לא נשלח", Toast.LENGTH_SHORT).show()
            } catch (_: SecurityException) {
            } finally { pending.finish() }
        }
    }
}
