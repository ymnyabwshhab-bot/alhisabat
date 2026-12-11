# دفتر الحسابات — مشروع Android (React Native / Expo)

تطبيق **دفتر الحسابات** لإدارة حسابات العملاء والموردين والمصروفات باللغة العربية الكاملة (RTL) مع قاعدة بيانات SQLite سريعة تعمل دون اتصال بالإنترنت، ونظام إشعارات SMS صامتة في الخلفية وواتساب تلقائي.

## المميزات الرئيسية
- واجهة عربية RTL كاملة مع جداول فرز سريعة وشريط إجماليات فوري (`له` / `عليه` / `الصافي`).
- قاعدة بيانات `expo-sqlite` محلية بوضع `WAL` مع تصدير/استيراد النسخ الاحتياطية `JSON`.
- وحدة أندرويد أصلية `DirectSmsModule.kt` لإرسال رسائل `SMS` تلقائياً في الخلفية بصلاحية `SEND_SMS` ودعم الشريحتين.
- دعم `WhatsApp Cloud API` وخدمة `WhatsAppAccessibilityService` وروابط `wa.me`.
- تصدير كشف الحساب بصيغة `PDF` وقفل التطبيق بالبصمة ورمز `PIN`.

## خطوات التشغيل والنشر على GitHub
```bash
cd react-native-android
npm install
npx expo prebuild --platform android
npx expo run:android
```

لبناء ملف APK جاهز للتثبيت عبر EAS:
```bash
eas build --platform android --profile preview
```
