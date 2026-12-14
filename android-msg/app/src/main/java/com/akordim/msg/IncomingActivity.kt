package com.akordim.msg

import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationManagerCompat

// מסך מלא כמו שיחה נכנסת: נפתח מההתראה כשהטלפון נעול או שהמסך כבוי
class IncomingActivity : Activity() {
    private val h = Handler(Looper.getMainLooper())
    private var chat = ""
    private var nid = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        render(intent)
        h.postDelayed({ finish() }, 60_000)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        render(intent)
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun render(i: Intent) {
        chat = i.getStringExtra("chat") ?: ""
        nid = i.getIntExtra("nid", 0)
        val title = i.getStringExtra("title") ?: "הודעה חדשה"
        val body = i.getStringExtra("body") ?: ""

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xFFF08A47.toInt(), 0xFFC2551B.toInt()))
            setPadding(dp(28), dp(90), dp(28), dp(48))
        }
        root.addView(TextView(this).apply {
            text = "הודעה חדשה"
            setTextColor(0xCCFFFFFF.toInt()); setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
            gravity = Gravity.CENTER
        })
        root.addView(ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(dp(120), dp(120)).apply { topMargin = dp(28); bottomMargin = dp(24) }
        })
        root.addView(TextView(this).apply {
            text = title
            setTextColor(Color.WHITE); setTextSize(TypedValue.COMPLEX_UNIT_SP, 30f); setTypeface(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER; maxLines = 2; ellipsize = TextUtils.TruncateAt.END
        })
        root.addView(TextView(this).apply {
            text = body
            setTextColor(Color.WHITE); setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
            gravity = Gravity.CENTER; maxLines = 6; ellipsize = TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f).apply { topMargin = dp(18) }
        })
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        row.addView(btn("פתיחה", 0xFF16A34A.toInt()) { openChat() })
        row.addView(View(this), LinearLayout.LayoutParams(dp(40), 1))
        row.addView(btn("סגירה", 0xFFDC2626.toInt()) { NotificationManagerCompat.from(this).cancel(nid); finish() })
        root.addView(row)
        setContentView(root)
    }

    private fun btn(label: String, color: Int, onClick: () -> Unit) = Button(this).apply {
        text = label
        setTextColor(Color.WHITE); setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f); isAllCaps = false
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        layoutParams = LinearLayout.LayoutParams(dp(110), dp(110))
        setOnClickListener { onClick() }
    }

    private fun openChat() {
        NotificationManagerCompat.from(this).cancel(nid)
        val go = {
            startActivity(Intent(this, MainActivity::class.java).putExtra("chat", chat)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            finish()
        }
        val km = getSystemService(KeyguardManager::class.java)
        if (km != null && km.isKeyguardLocked) {
            km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
                override fun onDismissSucceeded() { go() }
            })
        } else go()
    }

    override fun onDestroy() {
        h.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
