-- Stack standard roadmap fields.
alter table public.roadmap_items add column if not exists target_on date;
alter table public.roadmap_items add column if not exists blocked_reason text;
alter table public.roadmap_items add column if not exists declined_reason text;
alter table public.roadmap_items drop constraint if exists roadmap_items_lane_check;
alter table public.roadmap_items add constraint roadmap_items_lane_check check (lane in ('now','next','later','done','declined'));
alter table public.roadmap_items drop constraint if exists roadmap_items_priority_check;
alter table public.roadmap_items add constraint roadmap_items_priority_check check (priority in ('critical','high','normal','low'));
