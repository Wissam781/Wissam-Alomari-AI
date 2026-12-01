# العقل الموحد — إعداد مزودي الذكاء الاصطناعي

## ما الذي تغير؟
يمكن لواجهة المحادثة تجربة مزود أساسي ثم الانتقال تلقائياً إلى مزود آخر عند نفاد الحصة أو تعطل الاتصال. يرسل الخادم تعليمات WISSAM AL-OMARI AI وسجل الرسائل نفسه في كل محاولة. الذي ينتقل هو نص المحادثة والتعليمات، وليس أوزان النموذج أو ذاكرته الداخلية.

## المزودون المدعومون
الترتيب الافتراضي: OpenAI، Gemini، Groq، Cloudflare Workers AI، OpenRouter، Mistral، Cohere، NVIDIA NIM، SambaNova.
يمكن تغيير الترتيب عبر متغير AI_PROVIDER_ORDER، مثال: gemini,groq,cloudflare,openai.

| المزود | السر المطلوب في Cloudflare | اسم النموذج الاختياري |
|---|---|---|
| OpenAI | OPENAI_API_KEY | OPENAI_MODEL |
| Google Gemini | GEMINI_API_KEY | GEMINI_MODEL |
| Groq | GROQ_API_KEY | GROQ_MODEL |
| Cloudflare Workers AI | CLOUDFLARE_API_TOKEN و CLOUDFLARE_ACCOUNT_ID | CLOUDFLARE_MODEL |
| OpenRouter | OPENROUTER_API_KEY | OPENROUTER_MODEL |
| Mistral | MISTRAL_API_KEY | MISTRAL_MODEL |
| Cohere | COHERE_API_KEY | COHERE_MODEL |
| NVIDIA NIM | NVIDIA_API_KEY | NVIDIA_MODEL |
| SambaNova | SAMBANOVA_API_KEY | SAMBANOVA_MODEL |

توجد أسماء نماذج افتراضية في الكود لتسهيل الإعداد، لكنها قد تتغير أو لا تكون متاحة في كل حساب أو منطقة. اضبط اسم النموذج الصحيح في Cloudflare عند الحاجة. لا تفترض أن كل نموذج أو حساب يملك حصة مجانية.

## التفعيل الآمن
- يبقى AI_ENABLED=false افتراضياً؛ لا يتصل الخادم بأي مزود حتى يفعّله المالك.
- أضف مفاتيح API كـ Secrets مشفرة في Cloudflare Pages، ولا تضعها في GitHub أو HTML أو JavaScript أو المحادثة.
- لا تعرض واجهة /api/health قيم المفاتيح؛ تعرض أسماء المزودين وحالة الإعداد فقط.
- لا توجد حالياً مصادقة مستخدمين أو حدود استخدام حسب الحساب أو سقف مالي شامل؛ لا تفتح الخدمة للجمهور قبل إضافتها.
- الانتقال التلقائي قد يرسل محتوى المحادثة إلى شركة مختلفة. راجع سياسات الخصوصية والاحتفاظ بالبيانات لكل مزود قبل تفعيل مفتاحه.

## سلوك الانتقال
يجرب الخادم المزودين حسب الترتيب. ينتقل عند أخطاء الحصة أو المصادقة أو التوافر أو الخادم أو فشل الشبكة. لا يعيد المحاولة عند أخطاء صيغة الطلب الواضحة (400/413/415/422). إذا فشل الجميع يعيد 503 برسالة عامة دون كشف تفاصيل المفاتيح.

## Cloudflare Pages
- مجلد الإخراج: نقطة الجذر، مع وجود functions/api في جذر المشروع.
- AI_ENABLED متغير نصي؛ اتركه false أثناء الإعداد والاختبار.
- بعد إضافة الأسرار والمتغيرات، أعد نشر Cloudflare Pages.
- GET /api/health يعرض حالة المزودين دون كشف قيمة السر.
- POST /api/chat يظل متوقفاً ما لم يكن AI_ENABLED=true.

## مراجع واجهات API
- Gemini OpenAI compatibility: https://ai.google.dev/gemini-api/docs/openai
- Groq: https://console.groq.com/docs/openai
- Cloudflare Workers AI: https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/
- OpenRouter: https://openrouter.ai/docs/api-reference/overview
- Mistral: https://docs.mistral.ai/inference/conversations/chat-completion
- Cohere compatibility: https://docs.cohere.com/v2/docs/compatibility-api
- NVIDIA NIM: https://docs.api.nvidia.com/
- SambaNova: https://docs.sambanova.ai/
