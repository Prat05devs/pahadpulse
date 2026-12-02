-- 070 — Ookla Q3 2026 (July-September) measurements for all thirteen districts.
--
-- Computed exactly as migration 049 computed Q2: Ookla's Q3 2026 fixed and mobile tiles were cut
-- to a box around Uttarakhand, each tile was assigned to the district whose OpenStreetMap
-- polygon covers the tile's centroid (ST_Covers on ST_Centroid), and the averages are weighted
-- by `tests`. 10,000 tiles and 86,668 tests fell inside the state, and no tile matched two
-- districts.
--
-- The method was checked by recomputing Q2 the same way before computing Q3: 24 of 049's 26
-- rows came out digit for digit, and the whole-state tile count (10,589) matched exactly. The
-- other two rows differ by one mobile tile (8 tests, 1 device) on the Pauri Garhwal - Tehri
-- Garhwal border, because OpenStreetMap's line there was edited between the September boundary
-- import and the 2026-12-02 one used here. Q2 is left as published.
--
-- Ookla's attribution names the quarter, so it now names both quarters the table holds.

UPDATE sources
   SET attribution = 'Speedtest(R) by Ookla(R) Global Fixed and Mobile Network Performance Maps, based on analysis by Ookla of Speedtest Intelligence data for Q2 and Q3 2026. Provided by Ookla and used under CC BY-NC-SA 4.0.',
       updated_at = (now() AT TIME ZONE 'utc')
 WHERE source_key = 'ookla-open-data';

INSERT INTO network_performance
  (area_id, kind, quarter_start, download_kbps, upload_kbps, latency_ms,
   tiles, tests, devices, source_id, fetched_at)
VALUES
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'almora'), 'fixed',
   DATE '2026-07-01', 60585, 62481, 19, 154, 1144, 354,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'almora'), 'mobile',
   DATE '2026-07-01', 115352, 13262, 36, 288, 1255, 522,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'bageshwar'), 'fixed',
   DATE '2026-07-01', 54592, 58644, 23, 57, 281, 82,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'bageshwar'), 'mobile',
   DATE '2026-07-01', 124207, 12493, 39, 78, 313, 116,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'chamoli'), 'fixed',
   DATE '2026-07-01', 37476, 38745, 20, 86, 509, 138,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'chamoli'), 'mobile',
   DATE '2026-07-01', 128846, 15476, 41, 200, 838, 360,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'champawat'), 'fixed',
   DATE '2026-07-01', 60135, 62199, 14, 90, 623, 171,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'champawat'), 'mobile',
   DATE '2026-07-01', 191611, 11575, 35, 133, 777, 219,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'dehradun'), 'fixed',
   DATE '2026-07-01', 71904, 69002, 19, 1280, 20023, 6167,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'dehradun'), 'mobile',
   DATE '2026-07-01', 164666, 18071, 35, 1388, 13727, 5452,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'haridwar'), 'fixed',
   DATE '2026-07-01', 70091, 72666, 16, 516, 7842, 1884,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'haridwar'), 'mobile',
   DATE '2026-07-01', 151668, 16828, 34, 918, 7250, 2831,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'nainital'), 'fixed',
   DATE '2026-07-01', 64048, 62305, 20, 665, 6499, 2054,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'nainital'), 'mobile',
   DATE '2026-07-01', 165386, 15862, 32, 717, 3859, 1792,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'pauri-garhwal'), 'fixed',
   DATE '2026-07-01', 62421, 59411, 19, 179, 1048, 371,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'pauri-garhwal'), 'mobile',
   DATE '2026-07-01', 108654, 13982, 37, 341, 1865, 621,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'pithoragarh'), 'fixed',
   DATE '2026-07-01', 43652, 39957, 50, 113, 1263, 263,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'pithoragarh'), 'mobile',
   DATE '2026-07-01', 92525, 12294, 52, 286, 1333, 543,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'rudraprayag'), 'fixed',
   DATE '2026-07-01', 23890, 22992, 33, 44, 166, 62,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'rudraprayag'), 'mobile',
   DATE '2026-07-01', 111311, 13808, 53, 149, 432, 218,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'tehri-garhwal'), 'fixed',
   DATE '2026-07-01', 42961, 37909, 27, 162, 1664, 514,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'tehri-garhwal'), 'mobile',
   DATE '2026-07-01', 136718, 15357, 39, 330, 2060, 662,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'udham-singh-nagar'), 'fixed',
   DATE '2026-07-01', 73793, 70937, 17, 564, 4881, 1339,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'udham-singh-nagar'), 'mobile',
   DATE '2026-07-01', 146183, 16667, 31, 1060, 6125, 2396,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'uttarkashi'), 'fixed',
   DATE '2026-07-01', 38534, 31635, 23, 58, 410, 111,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc')),
  ((SELECT id FROM areas WHERE type = 'district' AND slug = 'uttarkashi'), 'mobile',
   DATE '2026-07-01', 149807, 15797, 41, 144, 481, 223,
   (SELECT id FROM sources WHERE source_key = 'ookla-open-data'), (now() AT TIME ZONE 'utc'))
ON CONFLICT (area_id, kind, quarter_start) DO UPDATE SET
  download_kbps = EXCLUDED.download_kbps,
  upload_kbps   = EXCLUDED.upload_kbps,
  latency_ms    = EXCLUDED.latency_ms,
  tiles         = EXCLUDED.tiles,
  tests         = EXCLUDED.tests,
  devices       = EXCLUDED.devices,
  source_id     = EXCLUDED.source_id,
  fetched_at    = EXCLUDED.fetched_at;

-- ROLLBACK
-- DELETE FROM network_performance WHERE quarter_start = DATE '2026-07-01';
-- UPDATE sources SET attribution = 'Speedtest(R) by Ookla(R) Global Fixed and Mobile Network Performance Maps, based on analysis by Ookla of Speedtest Intelligence data for Q2 2026. Provided by Ookla and used under CC BY-NC-SA 4.0.'
--  WHERE source_key = 'ookla-open-data';
