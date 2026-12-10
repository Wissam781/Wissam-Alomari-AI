# WISSAM AL-OMARI AI

منصة رقمية بهوية سوداء وذهبية، تجمع الذكاء الاصطناعي والأمن السيبراني والإبداع والمشاريع والمجتمع.

## روابط الواجهة المنشورة على GitHub Pages
- الرئيسية: https://wissam781.github.io/Wissam-Alomari-AI/
- المحادثة: https://wissam781.github.io/Wissam-Alomari-AI/chat.html
- الحسابات (واجهة تجريبية): https://wissam781.github.io/Wissam-Alomari-AI/account.html
- مركز المالك (معاينة): https://wissam781.github.io/Wissam-Alomari-AI/owner-console.html
- دليل العوالم: https://wissam781.github.io/Wissam-Alomari-AI/worlds.html
- WISSAM SOCIAL (نموذج محلي تجريبي): https://wissam781.github.io/Wissam-Alomari-AI/social.html

## حالة التشغيل
- GitHub Pages ينشر الواجهة الثابتة فقط.
- وظائف الخادم في `functions/api` موجودة الآن في الفرع الرئيسي، لكنها تحتاج نشر المشروع على Cloudflare Pages؛ GitHub Pages لا يشغّلها.
- أساس الحسابات والجلسات وإدارة المالك وواجهات أولية للمجتمع والنقاط مدمج في `main`.
- قاعدة Cloudflare D1 لم تُنشأ أو تُربط بعد؛ ملف `wrangler.toml` يحتوي معرّفاً تجريبياً يجب استبداله بمعرّف قاعدة حقيقية قبل النشر.
- تهيئة المالك تتطلب `OWNER_BOOTSTRAP_TOKEN` كسر مشفر في Cloudflare.
- تشغيل الذكاء الاصطناعي والطلبات المدفوعة يبقى مغلقاً افتراضياً حتى موافقة المالك وإعداد حدود الإنفاق.
- WISSAM SOCIAL ما زال نموذجاً محلياً؛ لا توجد مزامنة فعلية بين المستخدمين حتى نشر الخادم واستكمال واجهات API.
- الحسابات تحتاج إعداد D1 والتحقق من النشر قبل أن تصبح متاحة للمستخدمين.
- لا توجد بوابة دفع أو اشتراكات فعالة حالياً.

## الإعداد
راجع [دليل إعداد النظام الخلفي](docs/BACKEND_SETUP_AR.md).
راجع [دليل تشغيل المحادثة على Cloudflare Pages](docs/AI_CHAT_SETUP.md).
راجع [دليل إعداد مزودي الذكاء الاصطناعي والتحويل الاحتياطي](docs/AI_PROVIDER_FAILOVER.md).
راجع [حالة النشر وخطوات Cloudflare](docs/DEPLOYMENT_STATUS_AND_CLOUDFLARE.md).

## الملكية
© 2026 WISSAM AL-OMARI AI — تأسيس وملكية: وسام العمري.
