// Supabase Edge Function: request-blog-staging
// Deployed with --no-verify-jwt because current public API keys are sb_publishable_*.
// Caller authentication is explicitly verified with Supabase Auth + is_bioplot_admin().
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const REPO = 'Bashir1370/BioPlot';
const WORKFLOW = 'preview-blog-staging.yml';
const TRUSTED_ORIGINS = new Set([
  'https://staging.bioplot.ir',
  'https://bioplot.ir',
  'http://localhost:5173',
]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function response(req: Request, status: number, data: Record<string,unknown>): Response {
  const origin = req.headers.get('origin') ?? '';
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json;charset=utf-8',
      'cache-control': 'no-store',
      'vary': 'Origin',
      'access-control-allow-origin': TRUSTED_ORIGINS.has(origin) ? origin : 'https://staging.bioplot.ir',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'authorization,apikey,content-type,x-client-info',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return response(req, 200, { ok:true });
  if (req.method !== 'POST') return response(req, 405, { error:'Only POST is allowed.' });

  const auth = req.headers.get('authorization') ?? '';
  const token = /^Bearer\s+([^\s]+)$/i.exec(auth)?.[1];
  if (!token) return response(req, 401, { error:'ابتدا وارد حساب مدیر شوید.' });

  let body:unknown;
  try {
    if (Number(req.headers.get('content-length') ?? 0) > 2048)
      return response(req, 413, { error:'درخواست بیش از حد بزرگ است.' });
    body = await req.json();
  } catch {
    return response(req, 400, { error:'درخواست انتشار معتبر نیست.' });
  }
  if (!body || typeof body!=='object' || Array.isArray(body))
    return response(req, 400, { error:'پارامترهای انتشار نامعتبرند.' });
  const args = body as Record<string,unknown>;
  const slug = args.slug;
  const revision = args.revision;
  if (typeof slug!=='string' || slug.length>100 || !SLUG.test(slug) ||
      !Number.isSafeInteger(revision) || Number(revision)<1)
    return response(req, 400, { error:'آدرس یا نسخه ذخیره‌شده مقاله معتبر نیست.' });

  const base = Deno.env.get('SUPABASE_URL');
  // A public key identifies the client; the user's session JWT establishes identity.
  const key = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY');
  if (!base || !key) return response(req, 503, { error:'پیکربندی اتصال Supabase ناقص است.' });
  try {
    const client = createClient(base, key, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
    });
    const {data:{user},error:userError} = await client.auth.getUser(token);
    if (userError || !user) return response(req, 401, {error:'نشست ورود معتبر نیست. دوباره وارد شوید.'});
    const {data:allowed,error:adminError}=await client.rpc('is_bioplot_admin');
    if (adminError || allowed!==true) return response(req, 403, {error:'فقط مدیر BioPlot اجازه ارسال مقاله به Staging را دارد.'});

    const {data:draft,error:dbError}=await client.from('blog_article_drafts')
      .select('slug,revision').eq('slug',slug).maybeSingle();
    if (dbError || !draft) return response(req, 404, {error:'پیش‌نویس ذخیره‌شده پیدا نشد.'});
    if (draft.revision !== revision)
      return response(req, 409, {error:'این پیش‌نویس از زمان ذخیره تغییر کرده است. صفحه را تازه‌سازی کنید.'});

    // A GitHub fine-grained Actions-write token is stored only as an Edge secret.
    // Never include any GitHub token in browser JavaScript or a database row.
    const ghToken=Deno.env.get('GITHUB_WORKFLOW_TOKEN');
    if (!ghToken) return response(req,503,{error:'اتصال امن انتشار به GitHub هنوز تنظیم نشده است. مدیر باید GITHUB_WORKFLOW_TOKEN را در Edge Function Secrets قرار دهد.'});

    const upstream = await fetch(
      'https://api.github.com/repos/'+REPO+'/actions/workflows/'+WORKFLOW+'/dispatches',
      {
        method:'POST',
        headers: {
          'authorization':'Bearer '+ghToken,
          'accept':'application/vnd.github+json',
          'x-github-api-version':'2022-11-28',
          'content-type':'application/json',
          'user-agent':'BioPlotEditorialPublisher/1.0',
        },
        body: JSON.stringify({ ref:'main',inputs:{slug,revision:String(revision)} }),
      },
    );
    if (upstream.status !== 204)
      return response(req,502,{error:'GitHub درخواست انتشار را نپذیرفت. دسترسی Actions توکن و فایل Workflow را بررسی کنید.',upstreamStatus:upstream.status});

    return response(req,202,{
      ok:true,
      message:'درخواست انتشار آزمایشی ثبت شد؛ انتشار هنوز کامل نشده است.',
      workflowUrl:'https://github.com/'+REPO+'/actions/workflows/'+WORKFLOW,
      previewFa:'https://staging.bioplot.ir/blog/fa/'+slug+'/',
      previewEn:'https://staging.bioplot.ir/blog/en/'+slug+'/',
      slug,revision,
    });
  } catch {
    return response(req,502,{error:'خطای ارتباط با سرویس انتشار. وضعیت GitHub و Supabase را بررسی کنید.'});
  }
});
