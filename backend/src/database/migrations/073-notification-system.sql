-- 073 — Notifications people choose, sent from a queue. See project/modules/notifications.md.
--
-- Until now every device got every warning, and one pass held every device in memory. Two
-- things change: a device says what it wants, and a notification becomes a stored row that is
-- sent page by page, so a restart continues where it stopped.

-- What a device asked for. Both are replaced whole each time the app registers.
ALTER TABLE device_tokens
  -- NULL: an app older than these choices. It gets what it always got (every warning and fire
  -- notice), on the one Android channel it has; a message naming a channel the phone does not
  -- have is never shown.
  ADD COLUMN topics   VARCHAR(16)[],
  -- The districts it follows. NULL: all of Uttarakhand.
  ADD COLUMN area_ids INTEGER[];

-- A journey someone asked to be briefed about. Deleted a day after departure.
CREATE TABLE device_trips (
  device_id    INTEGER NOT NULL REFERENCES device_tokens(id) ON DELETE CASCADE,
  -- A place in the official travel guide, or the district itself.
  destination  VARCHAR(64) NOT NULL,
  area_id      INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  departs_at   TIMESTAMP NOT NULL,
  PRIMARY KEY (device_id, destination, departs_at)
);
CREATE INDEX idx_device_trips_departs_at ON device_trips (departs_at);

-- The queue. One row per thing to say, however many people are told.
CREATE TABLE notifications (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- What it is about, e.g. `warning:412`. UNIQUE is what stops a thing being announced twice.
  dedupe_key        VARCHAR(128) NOT NULL UNIQUE,

  topic             VARCHAR(16) NOT NULL
                      CHECK (topic IN ('warnings', 'roads', 'earthquakes', 'fires', 'trips')),
  -- Who is told. `everyone`: every device. `area`: devices covering `area_ids`, whatever
  -- topics they chose. `topic`: those that also chose the topic. `trip`: that departure.
  reach             VARCHAR(16) NOT NULL CHECK (reach IN ('everyone', 'area', 'topic', 'trip')),
  -- Empty: the whole state.
  area_ids          INTEGER[] NOT NULL DEFAULT '{}',
  trip_destination  VARCHAR(64),
  trip_departs_at   TIMESTAMP,

  -- Lower is sent first, even when a larger send is already under way.
  rank              SMALLINT NOT NULL,
  -- The Android channel, which carries the sound and vibration the reader chose for it.
  channel           VARCHAR(16) NOT NULL,
  title_en          TEXT NOT NULL,
  title_hi          TEXT NOT NULL,
  body_en           TEXT NOT NULL,
  body_hi           TEXT NOT NULL,
  -- What the app opens when it is tapped.
  data              JSONB NOT NULL,
  -- After this it is not news: the sender stops, and the phone drops it if still undelivered.
  expires_at        TIMESTAMP NOT NULL,

  -- Progress. Devices are sent to in id order, so one number says who has been told.
  last_device_id    INTEGER NOT NULL DEFAULT 0,
  accepted          INTEGER NOT NULL DEFAULT 0,
  failed_attempts   SMALLINT NOT NULL DEFAULT 0,
  -- Not to be picked up before this: held by a sender now, or waiting to retry.
  available_at      TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  finished_at       TIMESTAMP,
  created_at        TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);
CREATE INDEX idx_notifications_waiting ON notifications (rank, id) WHERE finished_at IS NULL;
CREATE INDEX idx_notifications_topic_created ON notifications (topic, created_at DESC);

-- Removing a device cascades to its tickets; without this each removal scans the whole table.
CREATE INDEX idx_push_notification_tickets_device ON push_notification_tickets (device_token);

-- What the previous version already announced, so the first pass does not repeat it.
INSERT INTO notifications
  (dedupe_key, topic, reach, rank, channel, title_en, title_hi, body_en, body_hi, data,
   expires_at, finished_at, created_at)
SELECT 'warning:' || id, 'warnings', 'everyone', 1, 'alerts', headline, headline, '', '', '{}',
       notified_at, notified_at, notified_at
  FROM alerts
 WHERE notified_at IS NOT NULL
   AND issued_at > (now() AT TIME ZONE 'utc') - INTERVAL '1 day';

INSERT INTO notifications
  (dedupe_key, topic, reach, area_ids, rank, channel, title_en, title_hi, body_en, body_hi, data,
   expires_at, finished_at, created_at)
SELECT 'fires:' || area_id || ':before-073', 'fires', 'topic', ARRAY[area_id], 5, 'fires',
       'Satellite fire detection', 'Satellite fire detection', '', '', '{}',
       notified_at, notified_at, notified_at
  FROM fire_district_notices
 WHERE notified_at > (now() AT TIME ZONE 'utc') - INTERVAL '1 day';

-- `notifications` now records what was announced. These partial indexes covered "not announced
-- yet" and would grow with every row. The `notified_at` columns and `fire_district_notices`
-- stay for one release, so the previous version can still run if this one is rolled back.
DROP INDEX IF EXISTS idx_alerts_pending_notification;
DROP INDEX IF EXISTS idx_fire_unnotified;

ALTER TABLE device_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE device_trips, notifications FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE device_trips, notifications FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE device_trips, notifications FROM authenticated';
  END IF;
END
$$;

-- ROLLBACK
-- DROP TABLE IF EXISTS notifications;
-- DROP TABLE IF EXISTS device_trips;
-- DROP INDEX IF EXISTS idx_push_notification_tickets_device;
-- ALTER TABLE device_tokens DROP COLUMN IF EXISTS topics, DROP COLUMN IF EXISTS area_ids;
-- CREATE INDEX idx_alerts_pending_notification ON alerts (issued_at DESC) WHERE notified_at IS NULL;
-- CREATE INDEX idx_fire_unnotified ON fire_detections (area_id) WHERE notified_at IS NULL;
