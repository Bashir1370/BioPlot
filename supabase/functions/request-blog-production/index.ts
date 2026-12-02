// Supabase Edge Function: request-blog-production
// Deployed with --no-verify-jwt because current public API keys are sb_publishable_*.
// Caller authentication is explicitly verified with Supabase Auth + is_bioplot_admin().
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const REPO = 'Bashir1370/BioPlot';
const PREVIEW = 'preview-blog-staging.yml';
const PRODUCTION = 'publish-blog-production.yml';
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
    if (adminError || allowed!==true) return response(req, 403, {error:'فقط مدیر BioPlot اجازه مدیریت انتشار مقاله را دارد.'});

    const {data:draft,error:dbError}=await client.from('blog_article_drafts')
      .select('slug,revision').eq('slug',slug).maybeSingle();
    if (dbError || !draft) return response(req, 404, {error:'پیش‌نویس ذخیره‌شده پیدا نشد.'});
    if (draft.revision !== revision)
      return response(req, 409, {error:'این پیش‌نویس از زمان ذخیره تغییر کرده است. صفحه را تازه‌سازی کنید.'});

    const ghToken=Deno.env.get('GITHUB_WORKFLOW_TOKEN');
    if (!ghToken) return response(req,503,{error:'توکن امن انتشار GitHub تنظیم نشده است.'});
    const headers={'authorization':'Bearer '+ghToken,'accept':'application/vnd.github+json','x-github-api-version':'2022-11-28','content-type':'application/json','user-agent':'BioPlotEditorialPublisher/1.0'};
    const root='https://api.github.com/repos/'+REPO+'/actions/';
    const previewTitle='Editorial preview '+slug+' r'+revision;
    const productionPrefix='Editorial production '+slug+' r'+revision+' preview ';
    type Run={id:number;display_title:string;status:string;conclusion:string|null;head_branch:string;event:string;path:string};
    const list=async(workflow:string):Promise<Run[]>=>{
      const r=await fetch(root+'workflows/'+workflow+'/runs?branch=main&event=workflow_dispatch&per_page=100',{headers});
      if(!r.ok)throw new Error('GitHub status HTTP '+r.status);
      const data=await r.json();
      return Array.isArray(data.workflow_runs)?data.workflow_runs:[];
    };
    const safe=(run:Run|undefined)=>run?{id:run.id,status:run.status,conclusion:run.conclusion,url:'https://github.com/'+REPO+'/actions/runs/'+run.id}:null;
    const action=args.action;
    if(action==='status'){
      const [pre,prod]=await Promise.all([list(PREVIEW),list(PRODUCTION)]);
      return response(req,200,{ok:true,slug,revision,
        preview:safe(pre.find(x=>x.display_title===previewTitle)),
        production:safe(prod.find(x=>x.display_title.startsWith(productionPrefix))),
      });
    }
    const previewRunId=args.previewRunId;
    if(action!=='publish'||args.approved!==true||!Number.isSafeInteger(previewRunId)||Number(previewRunId)<1)
      return response(req,400,{error:'تأیید صریح نسخه بررسی‌شده الزامی است.'});
    const [pre,prod]=await Promise.all([list(PREVIEW),list(PRODUCTION)]);
    const preview=pre.find(x=>x.display_title===previewTitle);
    if(!preview||preview.id!==previewRunId||preview.status!=='completed'||preview.conclusion!=='success')
      return response(req,409,{error:'آخرین پیش‌نمایش این نسخه باید موفق باشد. دوباره وضعیت را بررسی کنید.'});
    const existing=prod.find(x=>x.display_title===productionPrefix+previewRunId);
    if(existing&&(existing.status!=='completed'||existing.conclusion==='success'))
      return response(req,409,{error:'انتشار این پیش‌نمایش قبلاً ثبت شده است. وضعیت را بررسی کنید.'});
    const upstream=await fetch(root+'workflows/'+PRODUCTION+'/dispatches',{
      method:'POST',headers,body:JSON.stringify({ref:'main',inputs:{slug,revision:String(revision),preview_run_id:String(previewRunId),approved:true}}),
    });
    if(!upstream.ok)return response(req,502,{error:'GitHub درخواست انتشار Production را نپذیرفت.',upstreamStatus:upstream.status});
    return response(req,202,{ok:true,slug,revision,message:'درخواست انتشار ثبت شد؛ موفقیت Deploy هنوز تأیید نشده است.'});
  } catch {
    return response(req,502,{error:'دریافت وضعیت یا ثبت انتشار ممکن نیست. اتصال GitHub و نصب Workflow جدید را بررسی کنید.'});
  }
});
