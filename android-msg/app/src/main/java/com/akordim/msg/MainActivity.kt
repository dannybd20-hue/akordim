package com.akordim.msg

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var web: WebView
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var pendingPerm: PermissionRequest? = null
    var isVisibleNow = false
        private set

    companion object {
        var instance: MainActivity? = null
        private const val REQ_FILE = 11
        private const val REQ_MIC = 12
        private const val REQ_NOTIF = 13
        private val HOST = Uri.parse(App.SITE).host
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = 0xFFEC742F.toInt()

        val box = FrameLayout(this)
        web = WebView(this)
        box.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        box.setBackgroundColor(0xFFEC742F.toInt())
        setContentView(box)
        // אנדרואיד 15: האפליקציה מצוירת מקצה לקצה, אז משאירים מקום לשורת הסטטוס, לכפתורי הניווט ולמקלדת
        ViewCompat.setOnApplyWindowInsetsListener(box) { v, ins ->
            val s = ins.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = ins.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(s.left, s.top, s.right, maxOf(s.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            userAgentString = "$userAgentString AkordimApp/1"
        }
        web.setBackgroundColor(0xFFFFFFFF.toInt())
        web.addJavascriptInterface(Bridge(), "AkordimApp")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                if (u.host == HOST && (u.path ?: "").startsWith("/akordim/msg")) return false
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) {}
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                return try {
                    val i = p.createIntent().addCategory(Intent.CATEGORY_OPENABLE)
                    if (p.mode == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    startActivityForResult(i, REQ_FILE); true
                } catch (e: Exception) { fileCb = null; false }
            }

            override fun onPermissionRequest(req: PermissionRequest) {
                runOnUiThread {
                    val wantsMic = req.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (wantsMic && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        pendingPerm = req
                        requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_MIC)
                    } else req.grant(req.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }.toTypedArray())
                }
            }
        }

        val chat = intent.getStringExtra("chat")
        web.loadUrl(if (chat != null) App.SITE + "#chat=" + Uri.encode(chat) else App.SITE)

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF)

        FirebaseMessaging.getInstance().token.addOnSuccessListener { t ->
            if (t != null) { App.prefs(this).edit().putString("token", t).apply(); sendToken(t) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val chat = intent.getStringExtra("chat") ?: return
        js("window.onAkordimOpen&&onAkordimOpen(" + JSONObject.quote(chat) + ")")
    }

    fun sendToken(t: String) = runOnUiThread { js("window.onAkordimToken&&onAkordimToken(" + JSONObject.quote(t) + ")") }
    fun ping() = runOnUiThread { js("typeof sync==='function'&&TIMER&&sync()") }
    private fun js(s: String) { if (::web.isInitialized) web.evaluateJavascript(s, null) }

    override fun onResume() {
        super.onResume()
        isVisibleNow = true
        web.onResume()
        NotificationManagerCompat.from(this).cancelAll()
        js("window.onAkordimResume&&onAkordimResume()")
    }

    override fun onPause() {
        isVisibleNow = false
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("(function(){try{if(typeof VIEW!=='undefined'&&VIEW!=='list'&&typeof showList==='function'&&document.getElementById('lHd')){showList();return true}}catch(e){}return false})()") { r ->
            if (r != "true") moveTaskToBack(true)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        if (req == REQ_FILE) {
            val cb = fileCb; fileCb = null
            if (cb == null) return
            if (res != RESULT_OK || data == null) { cb.onReceiveValue(null); return }
            val clip = data.clipData
            val uris = if (clip != null) Array(clip.itemCount) { clip.getItemAt(it).uri } else data.data?.let { arrayOf(it) }
            cb.onReceiveValue(uris)
            return
        }
        super.onActivityResult(req, res, data)
    }

    override fun onRequestPermissionsResult(req: Int, perms: Array<out String>, res: IntArray) {
        if (req == REQ_MIC) {
            val p = pendingPerm; pendingPerm = null
            if (p != null) {
                if (res.isNotEmpty() && res[0] == PackageManager.PERMISSION_GRANTED) p.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else p.deny()
            }
        }
        if (req == REQ_NOTIF) js("window.onAkordimResume&&onAkordimResume()")
    }

    inner class Bridge {
        @JavascriptInterface fun getToken(): String = App.prefs(this@MainActivity).getString("token", "") ?: ""

        @JavascriptInterface fun notificationsAllowed(): Boolean = NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()

        @JavascriptInterface fun fullScreenAllowed(): Boolean =
            if (Build.VERSION.SDK_INT >= 34) getSystemService(NotificationManager::class.java).canUseFullScreenIntent() else true

        @JavascriptInterface fun fsPref(): Boolean = App.prefs(this@MainActivity).getBoolean("fs", true)

        @JavascriptInterface fun setFsPref(on: Boolean) { App.prefs(this@MainActivity).edit().putBoolean("fs", on).apply() }

        @JavascriptInterface fun openFullScreenSettings() = runOnUiThread {
            try {
                if (Build.VERSION.SDK_INT >= 34)
                    startActivity(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:$packageName")))
                else openNotif()
            } catch (_: Exception) { openNotif() }
        }

        @JavascriptInterface fun openNotificationSettings() = runOnUiThread { openNotif() }

        @JavascriptInterface fun version(): String = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (_: Exception) { "" }
    }

    private fun openNotif() {
        try {
            startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
    }
}
