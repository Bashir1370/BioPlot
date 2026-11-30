-- Editorial drafts for the BioPlot learning hub. Drafts are never served to visitors.
-- Applying this migration is required before editors can save drafts in Supabase.
begin;
create table if not exists public.blog_article_drafts (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 100),
  content jsonb not null check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 180000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.blog_article_drafts enable row level security;
revoke all on public.blog_article_drafts from public,anon,authenticated;
grant select,insert,update,delete on public.blog_article_drafts to authenticated;
drop policy if exists blog_article_drafts_admin_only on public.blog_article_drafts;
create policy blog_article_drafts_admin_only on public.blog_article_drafts
 for all to authenticated using (public.is_bioplot_admin()) with check (public.is_bioplot_admin());
commit;
