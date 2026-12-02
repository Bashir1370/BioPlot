# Permanent editorial publication

The existing Staging preview remains temporary. The updated preview workflow records its exact manifest as a 30-day artifact after the FTPS upload. An administrator must request a fresh preview (old runs have no artifact), verify both public Staging URLs, then check status in the editor and explicitly confirm Production.

A separate authenticated Edge Function request-blog-production uses the existing Actions read/write GITHUB_WORKFLOW_TOKEN. It checks user identity, admin role, current draft revision, and latest successful named preview. No browser secret and no new Supabase database schema are required. Deploy the new Edge Function after merging the workflow. Use verify_jwt=false only because the function explicitly validates the user's JWT with Auth and the admin RPC, matching the existing staging function.

The new workflow verifies the preview run and downloads its immutable manifest, reads exactly one current draft using the existing Staging secrets, compares the article contents, validates its public image, builds and tests the full bilingual release. The Production environment then receives the tested artifact, persists ONLY articles.json to main via the workflow's repository-scoped GITHUB_TOKEN (no force push, fails on concurrent edits), and uploads the exact build via the existing verified FTPS script. It shares the Production deployment lock. The GITHUB_TOKEN push does not automatically trigger other workflows. The workflow retains its release artifact for 90 days. If branch rules reject the commit, no upload starts; do not bypass protections. If upload fails after the commit, the status is failed, not published; re-run the failed job or request again after checking main. A future normal deploy uses the committed article. Drafts remain saved, including after publication.

Status is fetched from GitHub by exact slug/revision run names (last 100 runs per workflow); older results may be unavailable, and a successful run reports upload success, not browser verification. Preview may be overwritten by other Staging deployments; review both links after the latest preview, and re-preview if needed. No draft is promoted merely by installing this feature. The service landing image is independent and is not changed. Before Production review the actual bilingual content, especially SEO title/description from older drafts. No automatic rewriting of editorial content.

Normal Staging deploys now explicitly restore robots disallow and blog noindex, preserving the existing preview safeguards.


## Fast publication upgrade

Editorial preview and production now use the narrow blog-only generator and the target's installed shared chrome. The approved manifest is still committed before uploading; only article/list pages, the public catalog, sitemap and Staging robots are eligible for transfer. The prior full-build workflow description above describes the superseded release method. See [deployment paths](deployment-paths.md).
