# Production private-route indexing guard

The frontend uploader intentionally excludes .htaccess. Do not remove that safeguard or overwrite the host's existing rules (especially Supabase API rewrites). Back up the current Production public_html/.htaccess first. Add the following block to the existing file (not to the Staging robots configuration):

```apache
# BioPlot: keep account, application and management routes out of search.
<IfModule mod_setenvif.c>
    SetEnvIfNoCase Request_URI "^/(account|dashboard|orders|design|admin|templates|editor)(/|\\.|$)" BIOPLOT_PRIVATE=1
</IfModule>
<IfModule mod_headers.c>
    Header always set X-Robots-Tag "noindex, nofollow" env=BIOPLOT_PRIVATE
    Header always set X-Robots-Tag "noindex, nofollow" env=REDIRECT_BIOPLOT_PRIVATE
</IfModule>
```

The second header rule covers Apache internal SPA rewrites that prefix environment variables with REDIRECT_. Exact behavior must be verified on the live Apache/LiteSpeed configuration. If either the website or the API stops responding, restore the backup and consult the host. Do not put noindex on the whole Production domain. This is an indexing signal, not authentication or authorization. Keep private routes crawlable so search engines can see the noindex directive; they remain protected by authentication and RLS.

Verify GET responses (not just HEAD), after any host/CDN cache purge:

```bash
for path in /account /dashboard /orders /design '/design?kind=figure' /admin/blog /templates.html /editor; do
  printf '\n%s\n' "$path"
  curl -sS -D - -o /dev/null "https://bioplot.ir$path" | grep -Ei '^HTTP/|^X-Robots-Tag:'
done
for path in / /blog/fa/ /services/fa/scientific-illustration/ /sitemap.xml; do
  printf '\n%s\n' "$path"
  curl -sS -D - -o /dev/null "https://bioplot.ir$path" | grep -Ei '^HTTP/|^X-Robots-Tag:'
done
```

Expected: noindex on the first group; no noindex on public pages in the second group. Check the existing order/account flows and public service/article pages in a browser. Use Search Console URL Inspection to confirm the public Home and a private URL. Staging should keep its existing blanket noindex rules. Do not change the live server until the current configuration has been backed up.

## Homepage and metadata

The initial HTML now contains a visible Persian Home fallback using the published source defaults and real service/article links, rather than a blank app shell. React still renders the existing Home; this is not full SSR of the editable CMS content. When the CMS copy changes, review the static copy for alignment. The runtime removes the Home fallback immediately on SPA paths.

The three targeted English titles and two descriptions were shortened in repository source. The service defaults and static service HTML are synchronized; any existing CMS overrides are not altered by this change. Check the rendered version before Production. Google may rewrite titles and snippets.

## Deployment sequence

Merge only after CI passes; main pushes deploy to Staging, and Production requires a separate manual workflow. A normal Staging deploy may replace a temporary editorial preview, which remains saved in Supabase. Re-run the editorial preview after the Staging checks if needed. Verify the Home in raw HTML, with and without JavaScript, and verify all private/public headers on the actual host before declaring the server-side task complete.
