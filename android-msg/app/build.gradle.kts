import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// המפתחות לא נמצאים בקוד: ה-workflow פותח את secret.enc עם הסוד MSG_SECRET שב-GitHub
val sec = Properties().apply {
    val f = rootProject.file("secret/s.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "com.akordim.msg"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.akordim.msg"
        minSdk = 27
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "1.0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "1")
        buildConfigField("String", "FB_KEY", "\"" + sec.getProperty("fbKey", "") + "\"")
        buildConfigField("String", "FB_APP", "\"" + sec.getProperty("fbApp", "") + "\"")
    }
    buildFeatures { buildConfig = true }

    signingConfigs {
        create("release") {
            storeFile = rootProject.file("secret/release.jks")
            storePassword = sec.getProperty("storePass", "")
            keyAlias = "msg"
            keyPassword = sec.getProperty("storePass", "")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.core:core-ktx:1.15.0")
}
