# تفعيل المحادثة الذكية على Cloudflare Pages

## ما تمت إضافته
- صفحة محادثة عربية متوافقة مع الهاتف: `chat.html`.
- نقطة خادم آمنة نسبياً: `functions/api/chat.js`.
- ربط Cloudflare Workers AI عبر binding باسم `AI`.
- لا توجد مفاتيح API أو أسرار داخل ملفات المتصفح أو المستودع.

## شرط التشغيل الحقيقي
هذا المسار لا يعمل على GitHub Pages وحده؛ GitHub Pages لا يشغّل Cloudflare Pages Functions. يجب نشر هذا المستودع كمشروع Cloudflare Pages، ثم تفعيل Workers AI binding باسم `AI` للمشروع. ملف `wrangler.toml` يعرّف الـ binding للمشاريع التي تقرأ إعدادات Wrangler.

## خطوات التفعيل المطلوبة من مالك الحساب
1. اربط المستودع `Wissam781/Wissam-Alomari-AI` بمشروع Cloudflare Pages، مع إبقاء النشر على فرع تطوير/معاينة أولاً وليس الإنتاج.
2. اجعل مجلد الإخراج `.`، واترك أمر البناء فارغاً لموقع HTML ثابت.
3. من إعدادات Functions / Bindings أضف Workers AI binding بالاسم `AI`.
4. انشر معاينة فرع `development/phase-1-foundation` فقط.
5. افتح رابط المعاينة ثم صفحة `chat.html` واختبر إرسال سؤال.

## حدود الأمان والاختبار
- لا تضع أي API key في HTML أو JavaScript.
- حدّ الرسائل 12 رسالة في الطلب، و4,000 حرف لكل رسالة.
- أضف Cloudflare Rate Limiting أو Turnstile قبل فتح الخدمة للعامة.
- لا يوجد حتى الآن تسجيل دخول أو حفظ للمحادثات.
- لا تدمج هذا الفرع إلى `main` ولا تنشره للإنتاج دون موافقة المالك.
- نجاح كتابة الملفات لا يعني أن الخدمة أصبحت متاحة على رابط GitHub Pages الحالي؛ يلزم تفعيل Cloudflare Pages وAI binding أولاً.
