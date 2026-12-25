# Velore Cashier

## محتويات الحزمة
- `index.html`: الموقع كاملًا في ملف واحد.

## قبل تشغيل الموقع
1. افتح مشروع Firebase الخاص بك.
2. من Project settings > General > Your apps انسخ إعدادات تطبيق الويب.
3. في `index.html` استبدل `ضع_API_KEY_هنا` بقيمة `apiKey` الصحيحة. وتأكد أن بقية قيم firebaseConfig تطابق مشروعك.
4. فعّل Google من Firebase Authentication > Sign-in method.
5. أنشئ Cloud Firestore.
6. أضف قواعد Firestore التي تسمح لكل مستخدم بالوصول إلى مجلد بياناته فقط:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

7. في Firebase Authentication > Settings > Authorized domains أضف نطاق GitHub Pages الخاص بك، مثل `yourname.github.io`.

## النشر على GitHub Pages
1. أنشئ مستودعًا باسم `velore-cashier`.
2. ارفع `index.html` إلى جذر المستودع (Root).
3. افتح Settings > Pages.
4. اختر Deploy from a branch، ثم `main` و`/(root)`، واضغط Save.
5. افتح الرابط الذي يظهر في صفحة Pages.

ملاحظة: لا ترفع مفاتيح خاصة أو كلمات مرور. Firebase Web API key ليس كلمة مرور، ويجب تأمين قاعدة البيانات بقواعد Firestore كما سبق.
