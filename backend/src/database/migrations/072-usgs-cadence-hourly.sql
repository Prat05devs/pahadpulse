-- 072 — the USGS earthquake source declares the cadence it is actually polled at.
--
-- 027 seeded `usgs-earthquakes` as 'realtime' (15 minutes), but the scheduler polls it once an
-- hour (INGESTION_SCHEDULE.SEISMIC_MS). Freshness is computed from the declared cadence, so the
-- feed went stale 15 minutes after every run and expired after 45: for a quarter of every hour
-- the site labelled a healthy, up-to-date feed as expired. Declaring 'hourly' makes the badge
-- true again: fresh until the next run is due, never expired while the poller is running.

UPDATE sources SET cadence = 'hourly' WHERE source_key = 'usgs-earthquakes';

-- ROLLBACK
-- UPDATE sources SET cadence = 'realtime' WHERE source_key = 'usgs-earthquakes';
