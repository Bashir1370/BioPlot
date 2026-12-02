# انتشار آزمایشی مقالات مجله BioPlot از پنل ادمین

این قابلیت یک نسخه مشخص از پیش‌نویس را از Supabase دریافت می‌کند، مقاله را در خروجی HTML فارسی و انگلیسی به‌صورت موقت جایگزین می‌کند و **فقط** Staging را به‌روز می‌کند. فایل `content/blog/articles.json` در GitHub و محیط Production در این مرحله تغییر نمی‌کنند.

## تنظیم اولیه (یک‌بار برای مدیر زیرساخت)

۱. در GitHub Repository > Settings > Environments > `staging` دو Secret ایجاد کنید:

- `SUPABASE_URL`: آدرس HTTPS پروژه Supabase فعلی BioPlot.
- `SUPABASE_SERVICE_ROLE_KEY`: کلید محرمانه server-side پروژه (کلید قدیمی `service_role` یا کلید جدید `sb_secret_*` از Supabase Project Settings > API Keys). نام Secret در Workflow ثابت است، اما هر دو قالب کلید پشتیبانی می‌شوند. این کلید را در چت، مرورگر، مخزن GitHub یا متغیرهای عمومی قرار ندهید.

۲. در GitHub یک **fine-grained personal access token** کوتاه‌مدت و محدود به مخزن `Bashir1370/BioPlot` بسازید: Repository permissions > Actions = Read and Write. این توکن صرفاً برای اجرای GitHub Actions استفاده می‌شود؛ نیازی به Contents Write نیست.

۳. در Supabase > Edge Functions > Secrets، نام `GITHUB_WORKFLOW_TOKEN` را با مقدار همین توکن ذخیره کنید. **توکن را به هیچ وجه داخل فایل کد یا SQL Editor قرار ندهید.**

۴. تابع `supabase/functions/request-blog-staging/index.ts` را در همان پروژه Supabase Deploy کنید. راه استاندارد CLI از مسیر ریشه مخزن (پس از ورود با حساب Supabase):

```bash
npx supabase login
npx supabase functions deploy request-blog-staging --project-ref bovvqelbnqocllsxssus --no-verify-jwt
```

پارامتر `--no-verify-jwt` به دلیل کلید جدید `sb_publishable_*` لازم است؛ **امنیت تابع خاموش نشده**: خود تابع توکن ورود کاربر را با Supabase Auth بررسی می‌کند، `is_bioplot_admin()` را می‌سنجد و فقط یک `slug` و `revision` معتبر را می‌پذیرد.

۵. از بخش `https://staging.bioplot.ir/admin/blog` مقاله را انتخاب و ذخیره کنید؛ زمانی که پیام ویرایش ذخیره‌نشده ندارید، «ارسال به Staging» را بزنید. پیام «درخواست ثبت شد» صرفاً اعلام صف‌شدن کار است. در Workflow زیر سبزشدن اجرا را بررسی کنید:

https://github.com/Bashir1370/BioPlot/actions/workflows/preview-blog-staging.yml

۶. فقط بعد از سبزشدن اجرای Workflow، هر دو صفحه `/blog/fa/{slug}/` و `/blog/en/{slug}/` را در **staging.bioplot.ir** مشاهده و بررسی کنید.

## معماری و تضمین‌های امنیتی

- توکن GitHub فقط در Supabase Edge Secrets است و در UI یا پایگاه داده ذخیره نمی‌شود.
- فقط مدیر با نشست معتبر می‌تواند Workflow را اجرا کند؛ تنظیمات URL، مسیر workflow و branch در سرور ثابت‌اند و از ورودی کاربر نمی‌آیند.
- GitHub Actions فقط یک نسخه دقیق از پیش‌نویس را با کلید server-side از Supabase می‌خواند. اگر پس از درخواست ویرایش شده باشد، به جای انتشار نسخه جدید به‌صورت پنهانی متوقف می‌شود.
- کد Python فایل‌های متنی و تصویر را پیش از ساخت صفحات اعتبارسنجی می‌کند و از HTML escaping پروژه استفاده می‌کند.
- Staging با فایل `robots.txt` حاوی `Disallow: /` و متای `noindex,nofollow` برای مقالات پیش‌نمایش محدود شده است. این محدودیت جلوی مشاهده مستقیم لینک توسط افراد دیگر را نمی‌گیرد؛ Staging محیط خصوصی نیست.
- این انتشار **موقت** است؛ انتشار معمول بعدی روی Staging ممکن است نسخه اصلی GitHub را دوباره جایگزین کند. تا زمان تأیید نهایی، نسخه مرجع در Supabase باقی می‌ماند.
- عملیات Production در این Workflow وجود ندارد. برای انتشار پایدار در Production باید مقاله تأییدشده به GitHub manifest منتقل شود، تست‌ها و Build اجرا شوند و انتشار Production با تأیید مدیر آغاز شود. این بخش در فاز بعد اضافه می‌شود.

## اگر دکمه خطا داد

- `تابع انتشار ... نصب نشده است`: ابتدا Edge Function را Deploy کنید.
- `اتصال امن انتشار ... تنظیم نشده`: `GITHUB_WORKFLOW_TOKEN` در Edge Secrets قرار نگرفته است.
- `GitHub درخواست انتشار را نپذیرفت`: اختیارات Actions توکن یا وجود workflow در main را بررسی کنید.
- `The Staging Supabase connection is not configured`: Secretهای دوگانه Staging در GitHub ناقص‌اند.
- `Draft has changed`: مقاله را ذخیره کنید و دوباره درخواست دهید.

نکته: اطلاعات محرمانه را در پاسخ به پیام خطا برای هیچ‌کس ارسال نکنید؛ تنها متن خطا و وضعیت Workflow کافی است.


## انتشار دائمی

پس از نصب مرحله دوم، راهنمای [انتشار دائمی](blog-production-publisher.md) را دنبال کنید. پیش‌نمایش‌های قدیمی فاقد artifact بررسی هستند؛ برای تأیید Production دوباره Staging را اجرا کنید.
