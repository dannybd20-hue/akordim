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
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationManagerCompat

// כרטיס קטן שקופץ באמצע המסך (גם כשהטלפון נעול או באפליקציה אחרת): ההודעה, תיבת תשובה, פתיחה וסגירה
class IncomingActivity : Activity() {
    private val h = Handler(Looper.getMainLooper())
    private var chat = ""
    private var nid = 0
    private var typing = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        render(intent)
        h.postDelayed({ if (!typing) finish() }, 45_000)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        render(intent)
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()
    private fun round(color: Int, r: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(r).toFloat() }

    private fun render(i: Intent) {
        chat = i.getStringExtra("chat") ?: ""
        nid = i.getIntExtra("nid", 0)
        val title = i.getStringExtra("title") ?: "הודעה חדשה"
        val body = i.getStringExtra("body") ?: ""
        val dark = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES
        val bg = if (dark) 0xFF1F2C34.toInt() else Color.WHITE
        val fg = if (dark) 0xFFE9EDEF.toInt() else 0xFF111B21.toInt()
        val mut = if (dark) 0xFF8696A0.toInt() else 0xFF667781.toInt()

        val root = FrameLayout(this).apply {
            setBackgroundColor(0x66000000)
            setOnClickListener { finish() }   // לחיצה מחוץ לכרטיס סוגרת
        }
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            background = round(bg, 22)
            elevation = dp(10).toFloat()
            setPadding(dp(18), dp(16), dp(18), dp(14))
            isClickable = true
        }

        // כותרת: סמל, שם השיחה, ✕
        val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        top.addView(ImageView(this).apply { setImageResource(R.mipmap.ic_launcher) }, LinearLayout.LayoutParams(dp(36), dp(36)))
        top.addView(TextView(this).apply {
            text = title; setTextColor(fg); setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f); setTypeface(typeface, Typeface.BOLD)
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END; setPadding(dp(10), 0, dp(10), 0)
        }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        top.addView(TextView(this).apply {
            text = "✕"; setTextColor(mut); setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f); setPadding(dp(8), dp(2), dp(4), dp(2))
            setOnClickListener { NotificationManagerCompat.from(this@IncomingActivity).cancel(nid); finish() }
        })
        card.addView(top)

        // ההודעה
        card.addView(TextView(this).apply {
            text = body; setTextColor(fg); setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            maxLines = 7; ellipsize = TextUtils.TruncateAt.END; setLineSpacing(0f, 1.15f)
            setPadding(dp(2), dp(12), dp(2), dp(14))
        })

        // תשובה ישירה
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val input = EditText(this).apply {
            hint = "תשובה…"; setTextColor(fg); setHintTextColor(mut); setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            background = round(if (dark) 0xFF2A3942.toInt() else 0xFFF0F2F5.toInt(), 20)
            setPadding(dp(14), dp(9), dp(14), dp(9)); maxLines = 4
            imeOptions = EditorInfo.IME_ACTION_SEND
            setOnFocusChangeListener { _, f -> if (f) typing = true }
        }
        val send = TextView(this).apply {
            text = "➤"; setTextColor(Color.WHITE); setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f); gravity = Gravity.CENTER
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0xFFEC742F.toInt()) }
            scaleX = -1f   // החץ פונה שמאלה, כמו שליחה בעברית
        }
        row.addView(input, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        row.addView(View(this), LinearLayout.LayoutParams(dp(8), 1))
        row.addView(send, LinearLayout.LayoutParams(dp(44), dp(44)))
        card.addView(row)

        val doSend = {
            val t = input.text.toString().trim()
            if (t.isNotEmpty()) {
                send.isEnabled = false; input.isEnabled = false; send.text = "…"
                Api.send(this, chat, t) { ok ->
                    if (ok) {
                        Toast.makeText(this, "נשלח ✓", Toast.LENGTH_SHORT).show()
                        NotificationManagerCompat.from(this).cancel(nid); finish()
                    } else {
                        Toast.makeText(this, "לא נשלח. נסו שוב או פתחו את השיחה", Toast.LENGTH_LONG).show()
                        send.isEnabled = true; input.isEnabled = true; send.text = "➤"
                    }
                }
            }
        }
        send.setOnClickListener { doSend() }
        input.setOnEditorActionListener { _, a, _ -> if (a == EditorInfo.IME_ACTION_SEND) { doSend(); true } else false }

        // פתיחת השיחה
        card.addView(TextView(this).apply {
            text = "פתיחת השיחה"; setTextColor(0xFFEC742F.toInt()); setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTypeface(typeface, Typeface.BOLD); gravity = Gravity.CENTER; setPadding(0, dp(12), 0, dp(2))
            setOnClickListener { openChat() }
        })

        val w = minOf(dp(340), resources.displayMetrics.widthPixels - dp(32))
        root.addView(card, FrameLayout.LayoutParams(w, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
        setContentView(root)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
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
