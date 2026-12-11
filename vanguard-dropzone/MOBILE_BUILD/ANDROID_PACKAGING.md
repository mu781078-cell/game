# Android APK / AAB Packaging Guide — Vanguard Zero: Dropzone (`MOBILE_BUILD`)

This `MOBILE_BUILD` directory is a **100% self-contained, offline-ready mobile web & Android WebView package** (zero external CDN URLs, zero remote APIs).

Because Android SDK / Gradle / Android Studio were not installed on the build host, no `.apk` binary was compiled here. You can package this folder into an installable Android APK using either method below:

## Option 1: Capacitor (Recommended — Fast CLI Build)
Requirements: Node.js + Android Studio / Android SDK (`ANDROID_HOME`).
```bash
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Vanguard Zero Dropzone" "com.vanguardzero.dropzone" --web-dir .
npx cap add android
npx cap sync android
npx cap open android
```
In Android Studio, set `android:screenOrientation="sensorLandscape"` in `AndroidManifest.xml`, then click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Option 2: Native Android Studio WebView Wrapper
1. Create an Empty Activity Android project (`minSdk 26`, `targetSdk 34`).
2. Copy the entire `MOBILE_BUILD` contents into `app/src/main/assets/www/`.
3. Set `android:screenOrientation="sensorLandscape"` and `android:hardwareAccelerated="true"` in `AndroidManifest.xml`.
4. Configure `WebView`:
   ```kotlin
   webView.settings.javaScriptEnabled = true
   webView.settings.domStorageEnabled = true
   webView.settings.allowFileAccess = true
   webView.settings.allowFileAccessFromFileURLs = true
   webView.settings.mediaPlaybackRequiresUserGesture = false
   webView.loadUrl("file:///android_asset/www/index.html")
   ```
5. Build APK via **Build → Build APK(s)** — runs 100% offline with `localStorage` saves, WebGL2 rendering, Web Audio sound, and full multi-touch controls.

## Option 3: Direct Offline Mobile Browser / PWA
- Copy `MOBILE_BUILD` to an Android phone and open `index.html` directly, or run `START_MOBILE_SERVER.bat` and visit `http://<PC-IP>:4174/` in Android Chrome (tap **Add to Home Screen** for fullscreen offline PWA).
