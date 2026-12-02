# Portfolio image SEO and reliable rendering

Run supabase/portfolio_showcase_metadata.sql against the existing project before deploying the new frontend. It adds six bounded text columns with empty defaults; it does not change RLS, images, active state or order. The existing admin-only UPDATE policy still applies. Never expose a service key to the browser.

Home renders the carousel directly under the three service cards. It fetches six public active records on mount; images use native lazy loading. A failed request shows retry rather than silently removing the gallery. The active image caption is optional and appears below the carousel, not over images. Existing titles are deliberately blank until an editor describes the actual images. In /admin/showcase expand each item's SEO form, fill both languages, then save. Replace images using existing controls and review metadata afterward.

For image indexing, real img src and alt attributes are available in rendered HTML without a scroll-triggered metadata fetch. This change does not copy gallery images into build-time static HTML or a sitemap: doing so could leave deactivated or removed images publicly listed until the next deployment. Google Images inclusion is not guaranteed. Verify on Staging (including logged-out, mobile, both languages, keyboard controls, refresh and admin save). Do not publish Production before review.
