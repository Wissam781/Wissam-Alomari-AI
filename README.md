# WISSAM AL-OMARI AI

منصة رقمية بهوية سوداء وذهبية، تجمع الذكاء الاصطناعي والأمن السيبراني والإبداع والمشاريع والمجتمع.

## روابط الواجهة المنشورة على GitHub Pages
- الرئيسية: https://wissam781.github.io/Wissam-Alomari-AI/
- المحادثة: https://wissam781.github.io/Wissam-Alomari-AI/chat.html
- مركز المالك (معاينة): https://wissam781.github.io/Wissam-Alomari-AI/owner-console.html
- دليل العوالم: https://wissam781.github.io/Wissam-Alomari-AI/worlds.html
- WISSAM SOCIAL (نموذج محلي تجريبي): https://wissam781.github.io/Wissam-Alomari-AI/social.html

## حالة التشغيل
- GitHub Pages ينشر الواجهة الثابتة.
- وظائف الخادم الموجودة في `functions/api` تحتاج نشر المشروع على Cloudflare Pages؛ لا تعمل على GitHub Pages.
- المحادثة تستخدم OpenAI Responses API عبر سر خادمي.
- تشغيل استدعاءات OpenAI مغلق افتراضياً عبر `OPENAI_ENABLED=false` لحماية الرصيد.
- صفحة WISSAM SOCIAL الحالية نموذج محلي تجريبي؛ المنشورات والتفاعلات محفوظة على الجهاز فقط.
- لا توجد حتى الآن مصادقة مستخدمين أو قاعدة بيانات أو مدفوعات أو إدارة مالك حقيقية.

## النظام الخلفي
- أضيفت في فرع التطوير بنية أولية للحسابات والجلسات وإدارة المستخدمين باستخدام Cloudflare Pages Functions وD1.
- راجع [دليل إعداد النظام الخلفي](docs/BACKEND_SETUP_AR.md). لم يتم ربط قاعدة D1 الفعلية أو نشر هذا الفرع بعد.

## دليل الإعداد
راجع [دليل تشغيل المحادثة على Cloudflare Pages](docs/AI_CHAT_SETUP.md).

راجع [حالة النشر وخطوات Cloudflare](docs/DEPLOYMENT_STATUS_AND_CLOUDFLARE.md).

## الملكية
© 2026 WISSAM AL-OMARI AI — تأسيس وملكية: وسام العمري.
