/** Every magic number in the codebase lives here. */

export const PAGINATION = {
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const CACHE_TTL = {
  /**
   * Geography changes only by migration, so it is cached hard.
   * A district boundary changing is a government act, not a user action.
   */
  STATIC: 24 * 60 * 60,
} as const;

/**
 * Ceiling on in-process cached responses.
 *
 * The cache key is the full URL, query string included, so without a ceiling every junk
 * variant (`?x=1`, `?x=2`, …) becomes a new entry held for up to 24 hours on a 512 MB
 * instance. Sized well above the legitimate key space (13 districts, 80 tehsils, their
 * sub-resources and the list endpoints); once reached, responses are served uncached
 * rather than evicting or growing.
 */
export const CACHE_MAX_ENTRIES = 5000;

/**
 * Per client address. An Indian mobile carrier puts thousands of phones behind one IPv4
 * address, the app spends about twenty requests opening, and a severe warning makes many of
 * them open it at once: at 3,000 the neighbours of 150 readers would have been refused just
 * then. 20,000 per 15 minutes is about a thousand openings; one abusive client at that ceiling
 * is 22 requests a second, nearly all answered from the response cache, against the 330 a
 * second measured on 2026-12-02. The website's own server-side calls are not counted (see
 * `ratelimit.middleware.ts`).
 */
export const RATE_LIMIT = {
  WINDOW_MS: 15 * 60 * 1000,
  MAX_REQUESTS: 20_000,
} as const;

export const BODY_LIMIT = '1mb';

export const CACHE_TTL_SOURCES = 60; // 1m — the list carries each source's last check time
export const CACHE_TTL_LIVE_VERSION = 20; // how late an open screen can learn of a change
export const CACHE_TTL_LIVE_SOURCE_STATUS = 60; // 1m — upstream health should stay current

/**
 * Expected seconds between updates, per cadence. The single input to freshness (DS-3).
 * `static` never goes stale: it is not expected to change at all.
 */
export const CADENCE_INTERVAL_SECONDS = {
  realtime: 15 * 60,
  hourly: 60 * 60,
  daily: 24 * 60 * 60,
  monthly: 30 * 24 * 60 * 60,
  // Ookla publishes one quarter at a time, a few weeks after it closes.
  quarterly: 91 * 24 * 60 * 60,
  annual: 365 * 24 * 60 * 60,
  static: Number.POSITIVE_INFINITY,
} as const;

/**
 * Grace multipliers on the cadence interval.
 * Within 1x it is fresh; up to 3x it is stale; beyond that it is expired.
 * Generous on purpose — government feeds are irregular, and crying stale on every
 * late publication trains people to ignore the badge.
 */
export const FRESHNESS_GRACE = { STALE_AFTER: 1, EXPIRED_AFTER: 3 } as const;

/** A run still `running` after this long is treated as dead, not as a lock (DS-4). */
export const INGESTION_RUN_TIMEOUT_SECONDS = 30 * 60;

/**
 * Sending notifications through Expo (services/notifications/).
 *
 * The limits are Expo's, checked 2026-12-08: 600 messages a second for the whole project, 100
 * messages or 1,000 receipt ids in one request, receipts ready after about 15 minutes and
 * deleted after 24 hours. https://docs.expo.dev/push-notifications/sending-notifications/
 */
export const PUSH = {
  EXPO_URL: 'https://exp.host/--/api/v2/push/send',
  EXPO_RECEIPTS_URL: 'https://exp.host/--/api/v2/push/getReceipts',
  /** This app's Expo identity (`owner` and `slug` in mobile/app.config.ts). */
  EXPERIENCE: '@wtsolutions5s-team/wt-it-solutions',
  TIMEOUT_MS: 15_000,

  BATCH_SIZE: 100,
  /** Batches sent at once. Expo's own SDK uses six connections. */
  PARALLEL_BATCHES: 6,
  /** Kept under Expo's 600: one lakh devices take about three and a half minutes. */
  MAX_PER_SECOND: 500,
  /** Waits before re-sending a batch that failed, then the notification itself backs off. */
  BATCH_RETRY_MS: [2_000, 4_000],
  /** Doubles with each failure in a row, up to the maximum. */
  BACKOFF_SECONDS: { FIRST: 10, MAX: 120 },
  /** How long a sender holds a notification: longer than its slowest page, retries included. */
  LEASE_SECONDS: 120,
  /** How often the sender looks for something new when the queue is empty. */
  POLL_MS: 5_000,

  RECEIPT_BATCH_SIZE: 1_000,
  MAX_RECEIPT_BATCHES: 200,
  RECEIPT_DELAY_MINUTES: 15,
  RECEIPT_RETENTION_HOURS: 24,
} as const;

/**
 * What is worth a notification, and for how long (project/modules/notifications.md).
 *
 * Each window stops a server that was down from announcing everything it missed. The
 * frequencies were measured on the real sources on 2026-12-08.
 */
export const NOTIFY = {
  /** How often the scheduler looks for something to announce: every tick. */
  INTERVAL_MS: 60 * 1000,
  RECEIPTS_MS: 5 * 60 * 1000,
  WARNING_WINDOW_HOURS: 3,
  MAX_WARNINGS_PER_PASS: 20,
  /** 42 of magnitude 4 or more in ten years around the state, and 4 of magnitude 5 or more. */
  EARTHQUAKE_MIN_MAGNITUDE: 4,
  EARTHQUAKE_EVERYONE_MAGNITUDE: 5,
  EARTHQUAKE_WINDOW_HOURS: 6,
  /**
   * National and state highways only: 150 of the 2,359 closures PWD listed from June to
   * December 2026. Announcing every village road would get the app muted.
   */
  ROAD_TYPES: ['NH', 'SH'],
  ROAD_WINDOW_HOURS: 6,
  /** PWD adds some closures days late. A closure older than this is not announced. */
  ROAD_MAX_AGE_HOURS: 24,
  /** A little over an hour, so a briefing arrives at least an hour before departure. */
  TRIP_LEAD_MINUTES: 75,
  MAX_TRIPS_PER_PASS: 50,
  /** A saved trip counts its district as followed from this long before departure to after. */
  TRIP_BEFORE_HOURS: 24,
  TRIP_AFTER_HOURS: 24,
  RETENTION_DAYS: 30,
} as const;

/** Trips one device can have saved at once. */
export const MAX_TRIPS_PER_DEVICE = 5;

/**
 * The in-process ingestion scheduler (services/ingestion/scheduler.ts).
 *
 * Intervals, not clock times: a job is due when this long has passed since its last run,
 * wherever that run came from. That is what lets a server that was asleep or redeploying
 * catch up on boot instead of waiting for the next wall-clock slot. The reasoning for each
 * cadence is on the job list in the scheduler.
 */
export const INGESTION_SCHEDULE = {
  /** How often the scheduler checks for due jobs. Also the slack on every interval. */
  TICK_MS: 60 * 1000,
  /**
   * Every 2 to 3 minutes, once the tick of slack is taken off. Uttarakhand's warnings take
   * effect the moment they are sent and most last under three hours (the ten in the feed on
   * 2026-12-08), so every minute here is a minute less for the person being warned.
   */
  ALERTS_MS: 3 * 60 * 1000,
  GDACS_MS: 30 * 60 * 1000,
  WEATHER_MS: 60 * 60 * 1000,
  AIR_QUALITY_MS: 60 * 60 * 1000,
  // USGS updates its feed within minutes of an earthquake.
  SEISMIC_MS: 10 * 60 * 1000,
  // A road can reopen within the hour; a slower poll would keep showing it closed.
  ROAD_CLOSURES_MS: 10 * 60 * 1000,
  // FIRMS publishes each satellite pass as it is processed, a few times an hour.
  FIRES_MS: 30 * 60 * 1000,
  ROLLUP_MS: 24 * 60 * 60 * 1000,
} as const;

/**
 * The run log keeps 30 days. It records every fetch of every source — about 1,000 a day with
 * warnings polled every few minutes — and nothing reads runs that old; each source's latest
 * successful run is always kept, because freshness is computed from it.
 */
export const INGESTION_RUN_RETENTION_DAYS = 30;

/**
 * Feeds whose silence somebody must be told about, with how long each may go without a
 * successful read. `GET /health/feeds` answers 503 past these, for an uptime monitor to act on.
 * Each allows several missed polls, so one slow response upstream does not wake anyone.
 */
export const CRITICAL_FEEDS = [
  { key: 'sachet-ndma', maxSilenceMinutes: 20 },
  { key: 'pwd-uk-road-closures', maxSilenceMinutes: 45 },
  { key: 'open-meteo', maxSilenceMinutes: 180 },
] as const;

/**
 * `GET /health/feeds` also answers 503 once a notification has waited this long. One lakh
 * devices take under four minutes, so a longer wait means sending has stopped.
 */
export const NOTIFICATIONS_LATE_AFTER_MINUTES = 15;

/** Uttarakhand has exactly 13 districts. The seed asserts this (rule GEO-6). */
export const UTTARAKHAND_DISTRICT_COUNT = 13;

export const CACHE_TTL_INDICATORS = 60 * 60; // 1h — per-area values and comparison
export const CACHE_TTL_INDICATOR_SERIES = 6 * 60 * 60; // 6h — trend and ranking change slowly

/**
 * The window the alerts page's "Recently expired" section looks back over.
 *
 * SACHET's nowcasts last three hours, so on a quiet day every warning in the feed has
 * lapsed and an active-only page is empty — which reads as broken rather than as calm.
 * 48 hours is two nights of weather: long enough that the section is rarely empty, short
 * enough that nothing in it is mistaken for current.
 */
export const RECENT_ALERTS = { DEFAULT_WINDOW_HOURS: 48, MAX_WINDOW_HOURS: 168 } as const;

/** Alerts change fast during an incident; short enough to be current, long enough to
 *  survive a front-page traffic spike (alerts.md §5). */
export const CACHE_TTL_ALERTS = 60;

export const IMD_CAP = {
  INDEX_URL: 'https://cap-sources.s3.amazonaws.com/in-imd-en/rss.xml',
  /** Bounds one ingestion run: the index typically holds ~10 items, this is a safety cap. */
  MAX_ITEMS_PER_RUN: 30,
  FETCH_TIMEOUT_MS: 10_000,
  FETCH_RETRIES: 2,
} as const;

export const PWD_ROAD_CLOSURES = {
  /** The public MISPWD dashboard. Filtered by `base_date`/`current_date` (IST dates). */
  URL: 'https://mis.pwduk.in/pwd/roadClosure',
  /**
   * First run, or a table with nothing still closed: reach back this far. The dashboard's own
   * default starts on 1 April; half a year covers a whole monsoon season.
   */
  INITIAL_WINDOW_DAYS: 180,
  /** Never fetch less than a week, so a status change on a recent closure is always seen. */
  MIN_WINDOW_DAYS: 7,
  /** A hard ceiling on how far back a still-closed road can pull the window. */
  MAX_WINDOW_DAYS: 365,
  // ~6 MB of HTML for a full season, ~300 KB gzipped on the wire.
  FETCH_TIMEOUT_MS: 45_000,
  FETCH_RETRIES: 1,
  USER_AGENT: 'PahadPulse/1.0 (+https://www.pahadpulse.live; public road information)',
  /**
   * The public API serves closures only while the last successful check is younger than
   * this. Older than that, a "closed" road may already be open: the API says the data is
   * stale instead of showing it as current.
   */
  MAX_DISPLAY_AGE_MS: 30 * 60 * 1000,
  /** How long a reopened road stays listed as "reopened", so earlier visitors see it clear. */
  REOPENED_LOOKBACK_MS: 24 * 60 * 60 * 1000,
} as const;

export const SACHET = {
  /**
   * The per-state CAP feed. SACHET filters to Uttarakhand at source, which is the whole
   * reason this source exists alongside the national IMD feed — see migration 011.
   */
  STATE_FEED_URL: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_uttarakhand.xml',
  ALERT_URL: 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=',
  POLYGON_URL: 'https://sachet.ndma.gov.in/cap_public_website/FetchPolygonXMLFile?identifier=',
  /** The state feed held 10 items when verified; this is a safety cap, not an expectation. */
  MAX_ITEMS_PER_RUN: 40,
  /**
   * A warning already read is read again only after this long, to pick up a cancellation.
   * Between those, a poll fetches the index and whatever is new, not every document.
   */
  REREAD_MS: 15 * 60 * 1000,
  FETCH_TIMEOUT_MS: 20_000,
  FETCH_RETRIES: 2,
} as const;

/**
 * Overpass, for OSM administrative boundaries.
 *
 * MIRRORS, plural, and in this order deliberately: the main overpass-api.de instance
 * answered "the server is probably too busy" on two of three attempts while this connector
 * was being built (2026-09-04), and private.coffee answered every time. A boundary refresh
 * that fails because one volunteer-run mirror is busy is a bad reason to have no map.
 */
export const OVERPASS = {
  MIRRORS: [
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ],
  /** OSM relation id for Uttarakhand (ISO 3166-2 `IN-UK`), verified 2026-09-04. */
  STATE_RELATION_ID: 9987086,
  /**
   * India's districts sit at admin_level 5, not the 6 that many countries use. Verified:
   * level 5 returns exactly our 13 districts; level 6 returns 80 tehsils.
   */
  DISTRICT_ADMIN_LEVEL: 5,
  /** Tehsils sit one level below districts. Verified: level 6 returns 80 relations. */
  TEHSIL_ADMIN_LEVEL: 6,
  FETCH_TIMEOUT_MS: 300_000,
  FETCH_RETRIES: 1,
  /**
   * Overpass's usage policy requires a self-identifying client, and the main instance
   * answers 406 Not Acceptable without one. Anonymous requests are also the first to be
   * rate-limited when a mirror is under load.
   */
  USER_AGENT: 'PahadPulse/0.1 (Uttarakhand public data portal)',
} as const;

/**
 * Douglas–Peucker tolerance, in degrees, for the geometry the map receives (GEO-5: the map
 * never receives full precision).
 *
 * 0.002° is roughly 200 m at this latitude. Full-precision Uttarakhand district boundaries
 * are ~46,000 points, which is about 1 MB of GeoJSON on every map load — over a mountain
 * connection that is the difference between a map and a blank screen. At district-and-above
 * zoom the simplified outline is visually identical.
 *
 * The full-precision geometry is still stored, in `geojson`; this only governs
 * `simplified_geojson`, which is what the API serves.
 */
export const BOUNDARY_SIMPLIFY_TOLERANCE_DEGREES = 0.002;

/** Alert geometry is simplified harder: it is advisory extent, not a legal boundary. */
export const ALERT_SIMPLIFY_TOLERANCE_DEGREES = 0.005;

/** The map's district layer is geography — it changes by migration. Cached like the rest. */
export const CACHE_TTL_MAP_DISTRICTS = 24 * 60 * 60;

/**
 * Observations are re-read hourly by the connector, so a 10-minute cache never serves a
 * reading the ingestion has already replaced, and absorbs a district page being refreshed.
 * Matches the TTL hydromet.md §5 specifies for `/areas/:slug/weather`.
 */
export const CACHE_TTL_OBSERVATIONS = 10 * 60;

/**
 * Open-Meteo — current conditions and daily forecast, by coordinate.
 *
 * No API key and no registration. Chosen over IMD's own endpoints for one reason that
 * outranks provenance here: Open-Meteo publishes under CC-BY 4.0, so its values may
 * actually be DISPLAYED. IMD's redistribution terms are unconfirmed, which is why
 * `imd-cap-alerts` sits at `may_redistribute = FALSE` and shows nothing (migration 009).
 *
 * This is a source-chain decision, not a claim that Open-Meteo outranks IMD (HYD-5): when
 * IMD's terms are confirmed it is added ahead of this one, and the source actually used is
 * always named in the response.
 */
export const OPEN_METEO = {
  FORECAST_URL: 'https://api.open-meteo.com/v1/forecast',
  /** WMO codes plus what the district panel shows. Order matters — see the connector. */
  CURRENT_FIELDS: [
    'temperature_2m',
    'relative_humidity_2m',
    'precipitation',
    'weather_code',
    'wind_speed_10m',
    'wind_direction_10m',
  ] as const,
  DAILY_FIELDS: [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'precipitation_sum',
  ] as const,
  /** IST. Open-Meteo aligns daily buckets to this, so forecast days are local days. */
  TIMEZONE: 'Asia/Kolkata',
  FORECAST_DAYS: 7,
  FETCH_TIMEOUT_MS: 15_000,
  FETCH_RETRIES: 2,
} as const;

/**
 * Open-Meteo Air Quality — Copernicus CAMS, by coordinate. Keyless, CC-BY 4.0.
 *
 * Modelled, not measured. CPCB runs real reference-grade monitors in Uttarakhand and those
 * are authoritative where they exist — but they exist in a handful of towns, and this
 * covers every district including the ones with no instrument at all. The UI says which it
 * is showing; the source registry note (migration 028) records why both can coexist.
 */
export const OPEN_METEO_AIR = {
  URL: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  CURRENT_FIELDS: [
    'pm10',
    'pm2_5',
    'carbon_monoxide',
    'nitrogen_dioxide',
    'sulphur_dioxide',
    'ozone',
    'us_aqi',
  ] as const,
  /**
   * The same pollutants again, as an hourly series.
   *
   * India's National AQI is defined over 24-hour averages (8-hour for CO and ozone), so the
   * spot reading `current` returns cannot produce one. Without this the index would have to
   * wait 16 hours after a fresh deployment before the hourly cron had accumulated CPCB's
   * minimum coverage — and would silently be an hourly value wearing a 24-hour label if
   * that minimum were not enforced.
   *
   * `us_aqi` is deliberately absent: it is a derived index, and storing a 72-hour series of
   * someone else's index has no use that the concentrations do not serve better.
   */
  HOURLY_FIELDS: [
    'pm10',
    'pm2_5',
    'carbon_monoxide',
    'nitrogen_dioxide',
    'sulphur_dioxide',
    'ozone',
  ] as const,
  /**
   * Two days back. A 24-hour window needs 24 hours of history, and the second day is margin
   * for a cron that has missed a run — not an appetite for history. Re-ingesting the same
   * hours is free: observations upsert on (station, metric, observed_at), so a repeated run
   * rewrites rows rather than multiplying them (HYD-1, DS-5).
   */
  PAST_DAYS: 2,
  TIMEZONE: 'Asia/Kolkata',
  FETCH_TIMEOUT_MS: 15_000,
  FETCH_RETRIES: 2,
} as const;

/**
 * USGS earthquakes, filtered to the Uttarakhand bounding box.
 *
 * Keyless and public domain (US Government work). The National Center for Seismology is
 * the Indian authority and should lead this source chain once its terms are known — the
 * same relationship IMD has to Open-Meteo for weather.
 */
export const USGS = {
  QUERY_URL: 'https://earthquake.usgs.gov/fdsnws/event/1/query',
  /**
   * How far back each run looks. Generous relative to the hourly schedule on purpose:
   * USGS revises magnitude and depth for hours after an event as more stations report, and
   * a window that only covered "since the last run" would freeze the first, roughest
   * estimate. Re-reading a settled event is free — the upsert replaces it (DS-5).
   */
  LOOKBACK_DAYS: 90,
  /**
   * No magnitude floor. A M2.5 in a fragile Himalayan valley is information; filtering the
   * feed to the dramatic ones would be this platform editorialising about what counts.
   * The UI decides what to foreground, the ingestion keeps everything.
   */
  MIN_MAGNITUDE: null,
  BBOX: { MIN_LAT: 28.4, MAX_LAT: 31.5, MIN_LNG: 77.5, MAX_LNG: 81.1 },
  MAX_ITEMS_PER_RUN: 500,
  FETCH_TIMEOUT_MS: 20_000,
  FETCH_RETRIES: 2,
} as const;

/** Seismic history is append-mostly and changes on ingestion, not on read. */
export const CACHE_TTL_SEISMIC = 5 * 60;

/**
 * NASA FIRMS active-fire detections (project/modules/wildfire.md).
 *
 * A detection is a satellite pixel hotter than its surroundings. It is usually a forest
 * fire in this state, but it can also be a crop-residue burn, a controlled burn or an
 * industrial heat source. It is never a report from the ground, and the product never
 * describes it as one (WLD-2).
 */
export const FIRMS = {
  AREA_URL: 'https://firms.modaps.eosdis.nasa.gov/api/area/csv',
  /**
   * The near-real-time products this polls. VIIRS on NOAA-20 and NOAA-21 resolve a 375 m
   * pixel, fine enough to separate two fires on one hillside. MODIS is 1 km, and it is kept
   * because Terra and Aqua cross at different times of day and fill gaps between VIIRS passes.
   */
  SOURCES: ['VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT', 'MODIS_NRT'],
  /**
   * The upstream query box, as FIRMS wants it: west,south,east,north. It is slightly wider
   * than the state, and the repository keeps only points that fall inside a district
   * boundary, so detections in Nepal, Himachal and Tibet never reach the table.
   */
  BBOX: '77.5,28.6,81.1,31.5',
  /**
   * Two days per run, polled every half hour. NRT data for a pass can arrive hours after
   * the overpass, and the upsert makes re-reading a pass free (DS-5).
   */
  DAY_RANGE: 2,
  FETCH_TIMEOUT_MS: 20_000,
  FETCH_RETRIES: 2,
  /** How far back the map layer reaches. Older than this is history, not a live fire. */
  MAP_WINDOW_HOURS: 48,
} as const;

export const CACHE_TTL_FIRES = 5 * 60;

/**
 * Fire notifications (services/notifications/announce.ts).
 *
 * At most one notification per district per cooldown. In a bad week in May, FIRMS reports
 * hundreds of hotspots a day across the state. A notification for each one would get the
 * app muted, and then the flood warnings would go unread too. (Product owner, 2026-09-29.)
 */
export const FIRE_PUSH = {
  COOLDOWN_HOURS: 24,
  /**
   * A detection that reaches us more than this long after the satellite saw it is not
   * news. It still goes on the map, but it does not trigger a notification. NRT latency
   * is about three hours, so this leaves room for a late pass.
   */
  WINDOW_HOURS: 12,
  /** `low` confidence is often sun glint or hot bare rock; it is mapped but never pushed. */
  CONFIDENCE: ['nominal', 'high'],
} as const;

/**
 * GDACS — the Global Disaster Alert and Coordination System (European Commission JRC + UN).
 *
 * Its RSS declares `<copyright>public domain</copyright>`, which is why this is seeded
 * `may_redistribute = TRUE` while IMD is not.
 *
 * Complements SACHET rather than duplicating it: SACHET carries Indian meteorological
 * warnings, GDACS carries scored disaster EVENTS (flood, earthquake, cyclone) with an
 * international GLIDE number. An event can appear in both, which is what the alerts upsert
 * key is for — they are separate sources, so they are separate rows, never merged (ALR-1).
 */
export const GDACS = {
  EVENT_LIST_URL: 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH',
  /** Flood, earthquake, tropical cyclone. The three that reach Uttarakhand. */
  EVENT_TYPES: 'EQ;TC;FL',
  COUNTRY: 'India',
  /**
   * Uttarakhand's bounding box, generously drawn. GDACS reports nationally, so events are
   * filtered to the state by point-in-box before anything is written — an Assam flood is
   * not this product's concern.
   */
  BBOX: { MIN_LAT: 28.4, MAX_LAT: 31.5, MIN_LNG: 77.5, MAX_LNG: 81.1 },
  MAX_ITEMS_PER_RUN: 50,
  FETCH_TIMEOUT_MS: 20_000,
  FETCH_RETRIES: 2,
} as const;
