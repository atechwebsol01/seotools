-- Reports sent from ATECH SEO Tools ("Send report to ATECH") land in the studio's
-- shared leads table with source 'seo-tools'. The owner is emailed by the existing
-- atech_notify_lead trigger; the per-connection limit in atech_leads_guard applies.
alter table public.atech_leads drop constraint atech_leads_source_known;
alter table public.atech_leads add constraint atech_leads_source_known
  check (source is null or source = any (array['magic-quote'::text, 'estimator'::text, 'contact-form'::text, 'live-chat'::text, 'seo-tools'::text]));
