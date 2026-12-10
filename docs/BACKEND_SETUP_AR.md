# إعداد النظام الخلفي — WISSAM AL-OMARI AI

هذه المرحلة تضيف أساس الحسابات والجلسات وإدارة المستخدمين ومخطط المجتمع على Cloudflare Pages Functions مع قاعدة D1. لا تعمل وظائف الخادم على GitHub Pages.

## ما أضيف
- تسجيل حساب، دخول، خروج، والتحقق من الجلسة.
- كلمات المرور باستخدام PBKDF2-HMAC-SHA-256 مع 210,000 دورة وملح عشوائي.
- رموز الجلسات عشوائية ولا يخزن منها إلا SHA-256، في Cookie من نوع HttpOnly وSecure وSameSite=Lax.
- تحديد محاولات الدخول والتسجيل، والتحقق من Origin وحدود حجم JSON.
- تهيئة مالك لمرة واحدة بسر Cloudflare، دون مسار عام لمنح دور المالك.
- API للمالك: عرض آخر 100 حساب، إيقاف/إعادة تفعيل حساب، ترقية عضو إلى مشرف، وسجل تدقيق.
- موجز منشورات عامة، إنشاء منشور للمستخدم المسجل، وإرسال بلاغ.
- جداول WISSAM SOCIAL والرسائل الخاصة والغرف والتفاعلات والنقاط والإحالات والاشتراكات.

## نقاط API
- POST /api/auth/register — { "email", "password", "displayName" }
- POST /api/auth/login — { "email", "password" }
- GET /api/auth/me
- POST /api/auth/logout
- POST /api/auth/claim-owner — { "token" } بعد تسجيل الدخول
- GET /api/admin/users
- PATCH /api/admin/users — { "userId", "status" } أو { "userId", "role" }
- POST /api/social/follow — { "userId", "action": "follow" أو "unfollow" }\n- POST /api/dm/permissions — { "targetUserId", "action" }\n- POST /api/dm/conversations — { "targetUserId" } بعد موافقة متبادلة\n- GET /api/wallet/balance\n- GET /api/social/posts?limit=20
- POST /api/social/posts — { "body" } ويتطلب تسجيل الدخول
- POST /api/social/reports — { "targetType", "targetId", "reason" } ويتطلب تسجيل الدخول

## إعداد Cloudflare
1. أنشئ قاعدة D1 باسم `wissam-alomari-db`.
2. اربطها بالمشروع باسم Binding هو `DB`.
3. استبدل `REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID` في `wrangler.toml` بمعرّف القاعدة الفعلي.
4. نفّذ بالترتيب:
   - `wrangler d1 execute wissam-alomari-db --remote --file=migrations/0001_identity.sql`
   - `wrangler d1 execute wissam-alomari-db --remote --file=migrations/0002_social_wallet.sql`
   - `wrangler d1 execute wissam-alomari-db --remote --file=migrations/0003_single_owner.sql`
5. أضف `OWNER_BOOTSTRAP_TOKEN` كـ Secret في Cloudflare Pages بقيمة عشوائية قوية لا تقل عن 32 بايت. لا تضعه في GitHub.
6. انشر فرع المعاينة على Cloudflare Pages واختبر على رابط المعاينة فقط.
7. أنشئ حسابك، سجل الدخول، ثم استخدم تهيئة المالك مرة واحدة. احذف السر بعد النجاح.

## ما لم يكتمل
- لم تُربط واجهات الموقع بنقاط API الجديدة.
- لا يوجد تحقق بريد إلكتروني أو استعادة كلمة مرور أو MFA.
- يلزم Cloudflare Turnstile وWAF وحدود المعدل على الحافة قبل فتح التسجيل للعامة.
- لا تزال بعض واجهات الرسائل والتفاعلات والغرف وإدارة البلاغات والنقاط والاشتراكات بحاجة إلى استكمال.
- مخطط الجداول لا يعني أن تلك الأنظمة تعمل.
- لم تُختبر الوظائف على قاعدة D1 فعلية ولم يتم نشرها إلى الإنتاج.
- لا يتم تغيير مفاتيح AI أو تفعيل أي استدعاءات مدفوعة.

استخدم HTTPS، ولا تخزن كلمات المرور أو رموز الجلسات بنص واضح. احتفظ بأسرار Cloudflare في Secrets فقط، وفعل نسخاً احتياطية دورية.
