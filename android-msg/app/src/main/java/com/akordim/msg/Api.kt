package com.akordim.msg

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// שליחת תשובה ישר מההתראה או מהכרטיס הקופץ, בלי לפתוח את האפליקציה.
// פרטי הכניסה מגיעים מהאפליקציה עצמה (כמו שהם נשמרים לשירות הרקע בדפדפן).
object Api {
    fun send(c: Context, chat: String, text: String, done: (Boolean) -> Unit) {
        val main = Handler(Looper.getMainLooper())
        Thread {
            var ok = false
            try {
                val a = JSONObject(App.prefs(c).getString("auth", "{}") ?: "{}")
                val api = a.optString("api")
                val body = JSONObject(a.optJSONObject("auth")?.toString() ?: "{}")
                body.put("a", "send"); body.put("chat", chat); body.put("text", text)
                if (api.isNotEmpty()) {
                    var h = URL(api).openConnection() as HttpURLConnection
                    h.requestMethod = "POST"; h.doOutput = true; h.instanceFollowRedirects = false
                    h.connectTimeout = 20000; h.readTimeout = 30000
                    h.setRequestProperty("Content-Type", "text/plain;charset=utf-8")
                    h.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                    var code = h.responseCode
                    var hops = 0
                    // Apps Script מחזיר הפניה לכתובת התשובה, שאותה מושכים ב-GET
                    while (code in 300..399 && hops++ < 5) {
                        val loc = h.getHeaderField("Location"); h.disconnect()
                        h = URL(URL(api), loc).openConnection() as HttpURLConnection
                        h.instanceFollowRedirects = false
                        code = h.responseCode
                    }
                    if (code == 200) {
                        val r = JSONObject(h.inputStream.bufferedReader().readText())
                        ok = r.optBoolean("ok")
                    }
                }
            } catch (_: Exception) {
            }
            main.post { done(ok) }
        }.start()
    }
}
