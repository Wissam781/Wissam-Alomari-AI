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
3. من لوحة Cloudflare افتح المشروع ثم Settings > Bindings > Add > Workers AI، واجعل اسم المتغير `AI`.
4. انتبه: استخدام Workers AI قد يترتب عليه استهلاك مدفوع حسب حدود وخطة حسابك. لا تفعّله أو تنفّذ اختبارات توليد قبل مراجعة الأسعار والحدود والموافقة على أي تكلفة محتملة.
5. انشر معاينة فرع `development/phase-1-foundation` فقط.
5. افتح رابط المعاينة ثم صفحة `chat.html` واختبر إرسال سؤال.

## حدود الأمان والاختبار
- وثائق Cloudflare الحالية تنص على إضافة Workers AI binding إلى Pages Function من لوحة Cloudflare عبر Settings > Bindings، ثم إعادة النشر؛ لا يكفي مجرد وجود ملف Wrangler.
- يجب وضع حماية من إساءة الاستخدام (Cloudflare Rate Limiting أو Turnstile أو Cloudflare Access للمعاينة) قبل فتح واجهة المحادثة للعامة.
- لا تضع أي API key في HTML أو JavaScript.
- حدّ الرسائل 12 رسالة في الطلب، و4,000 حرف لكل رسالة.
- أضف Cloudflare Rate Limiting أو Turnstile قبل فتح الخدمة للعامة.
- لا يوجد حتى الآن تسجيل دخول أو حفظ للمحادثات.
- لا تدمج هذا الفرع إلى `main` ولا تنشره للإنتاج دون موافقة المالك.
- نجاح كتابة الملفات لا يعني أن الخدمة أصبحت متاحة على رابط GitHub Pages الحالي؛ يلزم تفعيل Cloudflare Pages وAI binding أولاً.
