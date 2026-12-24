-- Photos are required for applications made on the new site (the submit functions
-- check this too). Applications from the old site may have none; this rule must not
-- stop the admin from changing their status.
alter table public.car_applications drop constraint if exists car_applications_require_photos;
alter table public.car_applications add constraint car_applications_require_photos
  check (cardinality(photo_storage_paths) > 0 or created_at < timestamptz '2026-12-24 12:00:00+00');
alter table public.vendor_applications drop constraint if exists vendor_applications_require_photos;
alter table public.vendor_applications add constraint vendor_applications_require_photos
  check (cardinality(photo_storage_paths) > 0 or created_at < timestamptz '2026-12-24 12:00:00+00');
