# BioPlot blog editor — draft-only foundation

The new /admin/blog page lets authenticated BioPlot admins copy existing articles, create bilingual drafts, edit article sections and SEO metadata, upload pictures, preview the result and export a JSON backup.

## Supabase activation

Apply supabase/migrations/20261130110000_blog_article_drafts.sql in the intended Supabase project before attempting to save drafts. Frontend deployment does not execute SQL migrations automatically.

The new table enables row-level security, and every read/write is limited to users passing is_bioplot_admin(). The existing published article content and CMS tables are untouched. Blog covers use the already-provisioned public `public-assets` bucket with the admin-only `public_assets_admin_insert` policy from the BioPlot foundation. They are public marketing images, not customer/private attachments. If the bucket or policy was not installed in this Supabase project, run the idempotent repair migration `supabase/migrations/20261130121500_blog_cover_storage.sql` from the Supabase SQL editor. It affects only `public-assets` blog-cover access; do not run the whole historical schema again.

## Publishing boundary

These are private editorial drafts, not public posts. Saving never updates the production website, article HTML, sitemap or search metadata. Current public blog files are still statically built from content/blog/articles.json. Exporting a JSON backup is not publishing.

The next phase should implement a secure, server-side publication bridge that commits reviewed editorial content, runs CI, publishes to staging, then releases to production after approval. Never put GitHub access tokens or Supabase service-role keys in frontend code.

## Test plan

- npm test and npm run build must pass.
- Anonymous and ordinary users cannot access drafts.
- An admin can edit, save, reload, and preview without changing live articles.
- Concurrent editing with an outdated revision is rejected.
- Check localized RTL and LTR fields on desktop and mobile.
