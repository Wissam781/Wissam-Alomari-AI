# حالة النشر وخطوات ربط Cloudflare

تاريخ آخر تحقق: 1 ديسمبر 2026.

## ما تم التحقق منه
- المستودع: `Wissam781/Wissam-Alomari-AI`.
- الفرع الرئيسي: `main`.
- آخر commit تم التحقق منه: `627cc53706f4140834143f77e2d216f08e26e87b`.
- GitHub Pages workflow للبناء والنشر اكتمل بنجاح على هذا commit.
- هذا يثبت نشر ملفات الموقع الثابتة، ولا يثبت تشغيل وظائف الخادم.

## ما لا يعمل على GitHub Pages
GitHub Pages يستضيف الملفات الثابتة فقط. ملفات:
- `functions/api/health.js`
- `functions/api/chat.js`

هي Cloudflare Pages Functions، ولا يتم تنفيذها على GitHub Pages. لذلك قد تفتح صفحات المنصة بينما يبقى `/api/health` و`/api/chat` غير متاحين.

## ما يلزم من حساب Cloudflare
هذه خطوات لوحة الحساب التي لا يمكن استكمالها من GitHub وحده:
1. افتح Cloudflare Dashboard ثم Workers & Pages.
2. أنشئ مشروع Pages جديداً أو افتح مشروعاً موجوداً، ثم اربطه بمستودع GitHub `Wissam781/Wissam-Alomari-AI`.
3. ابدأ بفرع معاينة لا بفرع الإنتاج.
4. إعدادات البناء لموقع HTML ثابت: Build command فارغ، وBuild output directory يساوي `.`.
5. تحقق أن Cloudflare اكتشف مجلد `functions` الموجود في جذر المستودع.
6. أضف `OPENAI_API_KEY` كـ Secret مشفر فقط، ولا تكتبه في GitHub أو HTML أو ترسله في المحادثة.
7. اترك `OPENAI_ENABLED` على `false` في كل البيئات إلى أن يوافق المالك على ميزانية الاستخدام.
8. انشر المعاينة ثم اختبر `/api/health` أولاً. يجب أن يعيد JSON بحالة `ok`.
9. اختبر `/api/chat` وهو متوقف؛ المتوقع 503 واضح، دون إرسال طلب مدفوع.
10. قبل الإطلاق العام، أضف Rate Limiting أو Turnstile ومصادقة المستخدمين وحدود استخدام لكل حساب.

## ملاحظات مهمة
- كود المحادثة يستخدم OpenAI Responses API ومعرّف النموذج `gpt-6-luna`. لا حاجة إلى Workers AI binding باسم `AI` لهذا التنفيذ.
- لا تفعّل `OPENAI_ENABLED=true` قبل مراجعة أسعار API وتحديد سقف إنفاق وموافقة المالك.
- لوحة المالك الحالية واجهة معاينة للقراءة فقط؛ ليست نظام إدارة محمياً.
- لا توجد قاعدة بيانات أو تسجيل دخول أو نظام اشتراكات/مدفوعات متصل حتى الآن.
- GitHub Pages يمكن إبقاؤه منشوراً كنسخة ثابتة حتى ينجح اختبار Cloudflare Pages.

## الروابط
- GitHub repository: https://github.com/Wissam781/Wissam-Alomari-AI
- GitHub Pages: https://wissam781.github.io/Wissam-Alomari-AI/
- Cloudflare Pages documentation: https://developers.cloudflare.com/pages/
