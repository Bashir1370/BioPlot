-- Restrict admin-only policies to signed-in users; do not grant anonymous callers the admin helper.
alter policy "portfolio_showcase_admin_read_all" on public.portfolio_showcase_items to authenticated;
alter policy "portfolio_showcase_admin_insert" on public.portfolio_showcase_items to authenticated;
alter policy "portfolio_showcase_admin_update" on public.portfolio_showcase_items to authenticated;
alter policy "portfolio_showcase_admin_delete" on public.portfolio_showcase_items to authenticated;
