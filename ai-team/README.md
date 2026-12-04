# فريق الذكاء الاصطناعي — WISSAM AL-OMARI AI

هذه البنية هي أساس أولي لتنسيق العمل بين OpenAI وGoogle Gemini عبر GitHub Actions.

## تدفق العمل
1. يضيف مالك المستودع الوسم `ai-task` إلى Issue.
2. ينشئ سير العمل مهمة برمجية عبر OpenAI API، على فرع `ai/task-<issue>-<slug>`، ثم يفتح Draft Pull Request إلى `main`.
3. يراجع Gemini التغييرات عبر Gemini API.
4. عند وجود ملاحظات جوهرية، يمكن لـ OpenAI إعداد تصحيح على نفس الفرع، بحد أقصى محاولتين.
5. لا يوجد دمج أو نشر تلقائي. قرار الدمج النهائي للمالك فقط.

## أسرار GitHub المطلوبة
أضفها يدوياً من Settings → Secrets and variables → Actions → New repository secret:
- `OPENAI_API_KEY`
- `GEMINI_API_KEY`
- `GH_AUTOMATION_TOKEN` (fine-grained PAT محدود بالمستودع؛ Contents: read وPull requests: write)

اختياري عبر Repository Variables:
- `OPENAI_MODEL` (الافتراضي: `gpt-6-luna`)
- `GEMINI_MODEL` (الافتراضي: `gemini-3.5-flash-lite`)

لا تضع المفاتيح في Issues أو ملفات المستودع أو المحادثات. لا يمكن لهذا الكود قراءة أو إنشاء Secrets من واجهة GitHub API.

## ضوابط الحماية
- تشغيل مهمة Issue يتطلب أن يكون منفذ إضافة الوسم هو مالك المستودع `Wissam781`.
- لا تستخدم `pull_request_target`.
- وظيفة مراجعة Gemini تعمل على نسخة base فقط، وتجلب diff عبر GitHub API؛ لا تشغّل كود PR مع الأسرار.
- سكربتات الذكاء الاصطناعي لا تعدّل ملفات workflows أو ملفات الأسرار أو إعدادات النشر أو migrations.
- لا تشغّل اختبارات PR في وظيفة تحمل مفاتيح API؛ الاختبارات تعمل في سير عمل منفصل بصلاحيات قراءة فقط.
- تصحيحات OpenAI محدودة بمحاولتين لكل PR عبر labels.
- المراجعة لا تستخدم حالة APPROVE ولا تدمج PR.
- لا يوجد نشر تلقائي إلى Cloudflare أو GitHub Pages.

## الحالة
هذه البنية لا تعمل قبل دمجها في `main` وإضافة الأسرار. لا تضف الأسرار قبل مراجعة الـ PR وفهم صلاحيات Actions.
