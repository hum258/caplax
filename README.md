# Clarix AI — تطبيق الأندرويد وواجهة الويب

هذا المستودع جاهز للبناء التلقائي عبر **GitHub Actions** لتوليد ملف تثبيت التطبيق **`Clarix-AI-Android-APK` (`app-debug.apk`)** بدون الحاجة لتثبيت Android Studio على جهازك.

## محتويات المشروع
- `www/`: ملفات تطبيق **Clarix AI** الكاملة (`index.html`, `styles.css`, `app.js`, `logo.png`, `manifest.json`).
- `assets/icon.png`: أيقونة التطبيق الرسمية بدقة `1024x1024`.
- `assets/splash.png`: شاشة البداية (الخلفية الأمامية عند فتح التطبيق) بالشعار الرسمي لـ **Clarix AI**.
- `capacitor.config.json`: إعدادات التطبيق باسم **Clarix AI** ومعرّف `com.clarix.ai.app`.
- `.github/workflows/build-apk.yml`: ملف البناء التلقائي لملف الـ APK على GitHub.
