# تشغيل المحادثة الذكية — WISSAM AL-OMARI AI

## البنية الحالية

- واجهة المحادثة: `chat.html`.
- مسار Pages Function: `functions/api/chat.js`، ويُستدعى عبر `/api/chat`.
- مزود النموذج في هذا الفرع: Cloudflare Workers AI عبر `env.AI.run`.
- النموذج المحدد: `@cf/meta/llama-3.1-8b-instruct-fast` (نسخة Fast النشطة).
- سبب الاختيار: النموذج الأساسي `@cf/meta/llama-3.1-8b-instruct` أُعلن إيقافه في 30 مايو 2026، بينما أبقت Cloudflare نسخة `-fast` ضمن النماذج النشطة. هذا تغيير تعريف نموذج فقط؛ لم يتم تشغيل أي استدلال أو استهلاك رصيد.
- يظل حد الإخراج مضبوطاً على 600 رمز عبر `max_tokens`، وهو الحقل الذي تعرضه صفحة توثيق نسخة Fast.
- المراجع الرسمية: https://developers.cloudflare.com/workers-ai/models/llama-3.1-8b-instruct-fast/ و https://developers.cloudflare.com/changelog/post/2026-05-08-planned-model-deprecations/.
- الواجهة لا تستدعي النموذج مباشرة؛ جميع الطلبات تمر عبر Pages Function.

## الحالة الآمنة الافتراضية

- `wrangler.toml` يضبط `CHAT_ENABLED = "false"`.
- لا يوجد AI binding في `wrangler.toml`؛ لم يتم تفعيله أو اختبار أي نموذج.
- يرفض POST الطلب قبل تحليل الجسم أو الوصول إلى النموذج ما لم تكن `CHAT_ENABLED` مساوية للنص `"true"`.
- يعرض GET حالات منفصلة: `disabled` عند إغلاق المحادثة، و`needs_configuration` عند نقص إعدادات النموذج أو Turnstile، و`provider_and_challenge_configured` عند وجود هذين الإعدادين مع تشغيل مفتاح المحادثة.
- الحالة الأخيرة تصف وجود إعدادات المزود والتحدي فقط؛ ولا تعني اكتمال المصادقة أو WAF أو حدود الحساب، ولا تسمح وحدها بالفتح العام.
- لا تعتبر وجود الملفات أو نجاح الاختبارات الوهمية دليلاً على اتصال الذكاء الاصطناعي فعلياً.

## حماية إساءة الاستخدام

تطبق نقطة API طبقات الحماية التالية قبل استدعاء النموذج:

- التحقق من Origin ومطابقته لأصل الطلب، مع العلم أن ذلك ليس مصادقة ويمكن للبرامج غير المتصفحية تزوير الترويسة.
- قبول `application/json` فقط.
- سقف جسم الطلب 72 KiB، ويُفحص أثناء القراءة حتى عند غياب `Content-Length`.
- 12 رسالة كحد أقصى، و4,000 حرف لكل رسالة، و16,000 حرف إجمالاً.
- قبول دوري `user` و`assistant` فقط، واشتراط أن تكون الرسالة الأخيرة من المستخدم.
- الاعتماد على `CF-Connecting-IP` الذي يضيفه Cloudflare، وعدم استخدام `X-Forwarded-For` بديلاً.
- محدد مؤقت داخل نسخة التنفيذ الواحدة: 5 طلبات لكل IP في 60 ثانية، مع `429` و`Retry-After` وسقف 2,000 مفتاح.
- التحقق الإلزامي من Turnstile على الخادم عبر Siteverify قبل أي استدعاء للنموذج.
- رفض الرمز المفقود أو الأطول من 2,048 حرفاً، والتحقق من `success` واسم المضيف و`action="chat"`.
- رفض الطلب إذا لم تُضبط مفاتيح Turnstile أو تعذّر الوصول إلى Siteverify.
- حد أقصى 600 token لإجابة النموذج، ورسائل أخطاء عامة لا تكشف تفاصيل المزود.
- تضيف ردود API ترويسات `Cache-Control: no-store` و`X-Content-Type-Options: nosniff` و`Referrer-Policy: no-referrer` و`X-Frame-Options: DENY`.

**قيود يجب عدم إغفالها:** محدد المعدل في الذاكرة محلي لكل isolate، وليس عداداً موزعاً على كل مناطق Cloudflare؛ كما أن Turnstile يقلل إساءة استخدام الروبوتات لكنه لا يثبت هوية المستخدم ولا يحل محل تسجيل الدخول. قبل فتح عام يلزم إعداد WAF/Rate Limiting على مستوى حساب Cloudflare، ومصادقة مستخدمين حقيقية أو سياسة وصول معتمدة، وحدود استخدام لكل حساب، ومراقبة الإنفاق وخطة إيقاف طارئ.

## إعداد Turnstile في المعاينة

1. ينشئ المالك Widget في لوحة Cloudflare Turnstile ويضيف اسم نطاق المعاينة المسموح.
2. يضاف `TURNSTILE_SITE_KEY` كمتغير بيئة عام في بيئة Preview لمشروع Pages.
3. يضاف `TURNSTILE_SECRET_KEY` كـ Secret مشفر في بيئة Preview فقط. لا يُكتب في GitHub أو Wrangler أو المتصفح ولا يُرسل في المحادثة.
4. تعيد GET قيمة Site Key العامة فقط بعد التأكد من وجود المفتاح السري؛ لا تعيد السر مطلقاً.
5. تعرض صفحة المحادثة التحدي وتطلب رمزاً جديداً لكل رسالة. يتحقق الخادم من الرمز لدى Cloudflare، ويتأكد من اسم المضيف واسم الإجراء.
6. إذا غاب أي إعداد أو فشل التحقق، تظل الرسالة مرفوضة ولا يتم استدعاء النموذج.

مرجع التحقق الرسمي: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

## إعداد Workers AI في Cloudflare Pages

- GitHub Pages يستضيف الملفات الثابتة فقط ولا ينفذ Pages Functions.
- اربط المستودع `Wissam781/Wissam-Alomari-AI` بمشروع Cloudflare Pages، واستخدم `development/phase-1-foundation` كمعاينة لا كفرع إنتاج.
- لموقع HTML ثابت: اترك Build command فارغاً واجعل مجلد الإخراج `.`، وتأكد أن `functions/api/chat.js` موجود في جذر المشروع.
- وثائق Cloudflare Pages Functions المحدّثة في 30 نوفمبر 2026 تسمح بإعداد Workers AI binding إما في ملف Wrangler أو من لوحة Cloudflare.
- من لوحة Cloudflare: Pages project > Settings > Preview environment > Bindings > Add > Workers AI، ثم اسم المتغير `AI` وإعادة نشر المعاينة.
- صيغة Wrangler المدعومة عند موافقة المالك لاحقاً هي قسم `[ai]` مع `binding = "AI"`. هذا الفرع يتعمد إبقاء القسم غائباً وعدم تفعيل الربط حتى الموافقة على الميزانية وضوابط الحماية.
- تحذّر Cloudflare من أن استخدام Workers AI يصل إلى حسابك ويترتب عليه استهلاك/رسوم حتى أثناء التطوير المحلي. لذلك لا تستخدم `wrangler pages dev --ai=AI` ولا تشغّل نموذجاً حقيقياً محلياً أو سحابياً قبل موافقة المالك على التكلفة والحدود.

مراجع Cloudflare الرسمية:
- Pages Functions bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Workers AI bindings (قسم Pages Functions): https://developers.cloudflare.com/workers-ai/configuration/bindings/

## الاختبارات

- الأمر: `npm test` باستخدام Node.js test runner.
- اختبارات API تستخدم دوال `AI.run` وهمية وتستبدل `fetch` الخاص بـ Turnstile بردود اختبارية؛ لا تتصل بنموذج حي ولا تستخدم مفتاحاً أو رصيداً.
- تغطي الاختبارات قفل التشغيل، Origin، نوع المحتوى، حدود الجسم والرسائل، IP، محدد المعدل، استجابة النموذج الوهمية، التحقق من Turnstile، رفض اسم المضيف/الإجراء غير المطابق، وحماية الواجهة وإعدادات النشر الآمنة.
- لا تُشغّل هذه الاختبارات نموذج Workers AI فعلياً. يلزم لاحقاً اختبار معاينة حقيقي بعد موافقة المالك وإعداد الحساب.
- يحتوي الفرع حالياً على 44 حالة اختبار: 27 API و7 لواجهة المحادثة و6 لإتاحة الصفحة الرئيسية و4 لسلامة إعدادات النشر.

## ما يمنع التجربة الحية حالياً

1. لا يوجد Cloudflare Pages preview موثق أو تم التحقق من نشره لهذا الفرع.
2. AI binding باسم `AI` غير مفعّل، وهذا مقصود حتى موافقة المالك على الاستهلاك.
3. مفاتيح Turnstile لم تُنشأ أو تُضبط في بيئة Preview.
4. لا توجد مصادقة مستخدمين ولا WAF/Rate Limiting على مستوى الحساب تم التحقق منهما.
5. `CHAT_ENABLED` يبقى `false` حتى اكتمال المتطلبات وموافقة المالك.

لا تفتح المحادثة للعامة قبل إكمال جميع الضوابط أعلاه ومراجعتها.
