-- Cover foreign keys flagged by the performance advisor.
create index if not exists admin_roles_created_by_idx on public.admin_roles (created_by);
create index if not exists marketing_spend_daily_campaign_id_idx on public.marketing_spend_daily (campaign_id);
create index if not exists seo_page_edits_site_slug_idx on public.seo_page_edits (site_slug);
