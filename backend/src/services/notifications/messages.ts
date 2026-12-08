import type {
  DistrictName,
  DueTripRow,
  LocalisedText,
  UnannouncedClosureRow,
  UnannouncedEarthquakeRow,
  UnannouncedFireRow,
  UnannouncedWarningRow,
} from '../../models/notification.model.js';
import { AlertSeverity } from '../../types/alert.js';
import { toIsoUtc } from '../../utils/datetime.js';
import { formatMoment } from '../assistant/format.js';
import { getTourismGuide } from '../tourism-guide.service.js';

/**
 * The words on the lock screen, in both languages. Nothing here reads a database or a clock.
 *
 * Every message says what a source reported and no more. None says a road is open, a place is
 * safe, or a journey should go ahead.
 */
export interface Message {
  title: LocalisedText;
  body: LocalisedText;
}

/** Long enough for an expanded notification; FCM and APNs refuse a payload over 4 KB. */
const MAX_BODY_LENGTH = 600;

const STATE: LocalisedText = { en: 'Uttarakhand', hi: 'उत्तराखंड' };

const SEVERITY_LABEL: Record<AlertSeverity, LocalisedText> = {
  [AlertSeverity.Extreme]: { en: 'Extreme warning', hi: 'अत्यधिक चेतावनी' },
  [AlertSeverity.Severe]: { en: 'Severe warning', hi: 'गंभीर चेतावनी' },
  [AlertSeverity.Moderate]: { en: 'Weather warning', hi: 'मौसम चेतावनी' },
  [AlertSeverity.Minor]: { en: 'Weather advisory', hi: 'मौसम सूचना' },
  [AlertSeverity.Unknown]: { en: 'Public alert', hi: 'सार्वजनिक चेतावनी' },
};

function shorten(text: string): string {
  return text.length <= MAX_BODY_LENGTH ? text : `${text.slice(0, MAX_BODY_LENGTH - 1).trimEnd()}…`;
}

function districtName(district: DistrictName): LocalisedText {
  return { en: district.name_en, hi: district.name_hi ?? district.name_en };
}

/** "Chamoli, Tehri Garhwal +2"; the state's name when no district is given. */
function listDistricts(districts: readonly DistrictName[]): LocalisedText {
  if (districts.length === 0) return STATE;
  const names = districts.slice(0, 2).map(districtName);
  const more = districts.length > 2 ? ` +${districts.length - 2}` : '';
  return {
    en: names.map((name) => name.en).join(', ') + more,
    hi: names.map((name) => name.hi).join(', ') + more,
  };
}

function moment(utc: string): string {
  return formatMoment(toIsoUtc(utc) ?? utc);
}

/**
 * The authority's own headline, never a rewrite of it (ALR-2), and who issued it: this app
 * passes warnings on and must never look like the body that issues them.
 */
export function warningMessage(warning: UnannouncedWarningRow): Message {
  const label =
    SEVERITY_LABEL[warning.severity as AlertSeverity] ?? SEVERITY_LABEL[AlertSeverity.Unknown];
  const where = listDistricts(warning.districts);
  const headline = shorten(warning.headline);
  return {
    title: { en: `${label.en} · ${where.en}`, hi: `${label.hi} · ${where.hi}` },
    body: {
      en: `${headline}\nIssued by ${warning.authority}`,
      hi: `${headline}\nजारीकर्ता: ${warning.authority}`,
    },
  };
}

/** A report of something that has happened, with the source's own place name (SEI-5, SEI-6). */
export function earthquakeMessage(event: UnannouncedEarthquakeRow): Message {
  const magnitude = Number(event.magnitude).toFixed(1);
  const when = moment(event.occurred_at);
  const depth = event.depth_km === null ? null : Math.round(Number(event.depth_km));
  return {
    title: { en: `Magnitude ${magnitude} earthquake`, hi: `${magnitude} तीव्रता का भूकंप` },
    body: {
      en:
        `${event.place}, at ${when}${depth === null ? '' : `, ${depth} km deep`}. ` +
        'Reported by USGS after the event; the details may be revised.',
      hi:
        `${event.place}, ${when}${depth === null ? '' : `, गहराई ${depth} किमी`}। ` +
        'घटना के बाद USGS की रिपोर्ट; विवरण बदल सकते हैं।',
    },
  };
}

function closureName(closure: UnannouncedClosureRow, km: string): string {
  // PWD's road names often end in stray punctuation.
  const name = closure.road_name.replace(/[\s.:]+$/, '');
  return closure.km_markers === null ? name : `${name} (${km} ${closure.km_markers})`;
}

/** All of one district's new closures in one message. `closures` is never empty. */
export function closuresMessage(
  district: DistrictName,
  closures: readonly UnannouncedClosureRow[],
): Message {
  const name = districtName(district);
  const count = closures.length;
  const named = closures.slice(0, 2);
  const more = count - named.length;
  const roads: LocalisedText = {
    en: named.map((c) => closureName(c, 'km')).join('; ') + (more > 0 ? ` and ${more} more` : ''),
    hi: named.map((c) => closureName(c, 'किमी')).join('; ') + (more > 0 ? ` और ${more} अन्य` : ''),
  };
  return {
    title: {
      en: `${count === 1 ? 'Highway' : `${count} highways`} reported closed · ${name.en}`,
      hi: `${count === 1 ? 'राजमार्ग' : `${count} राजमार्ग`} बंद होने की सूचना · ${name.hi}`,
    },
    body: {
      en: shorten(
        `${roads.en}. Reported to PWD Uttarakhand. It may have changed, so check before you travel.`,
      ),
      hi: shorten(
        `${roads.hi}। PWD उत्तराखंड को मिली सूचना। स्थिति बदल सकती है, यात्रा से पहले जाँच लें।`,
      ),
    },
  };
}

/**
 * Says what the satellite saw and nothing more. A hot pixel can be a crop burn as easily as a
 * forest fire, and "forest fire in Almora" would be this product asserting something neither
 * NASA nor the Forest Department stated (WLD-2).
 */
export function firesMessage({ district, detections }: UnannouncedFireRow): Message {
  const name = districtName(district);
  return {
    title: {
      en: `Satellite fire detection · ${name.en}`,
      hi: `उपग्रह से आग का संकेत · ${name.hi}`,
    },
    body: {
      en:
        `NASA satellites detected ${detections} heat ` +
        `${detections === 1 ? 'signature' : 'signatures'} in the last 12 hours. It may be a ` +
        'forest fire or a controlled burn and is not confirmed on the ground. See the map.',
      hi:
        `नासा उपग्रहों ने पिछले 12 घंटों में ${detections} जगह असामान्य गर्मी दर्ज की। यह जंगल ` +
        'की आग या नियंत्रित जलाना हो सकता है। ज़मीन पर पुष्टि नहीं हुई है। नक्शे पर देखें।',
    },
  };
}

/** The signals a briefing reports, already worded by the travel check. */
export interface TripSignals {
  warnings: LocalisedText;
  weather: LocalisedText;
  roads: LocalisedText;
}

/** The travel guide's name for a destination, or the district's. */
function destinationName(trip: DueTripRow): LocalisedText {
  const guide = getTourismGuide();
  const dham = guide.charDham.find((place) => place.slug === trip.destination);
  if (dham !== undefined) return { en: dham.name, hi: dham.nameHi };
  const place = [...guide.pilgrimages, ...guide.destinations].find(
    (candidate) => candidate.slug === trip.destination,
  );
  return place === undefined ? districtName(trip.district) : { en: place.name, hi: place.name };
}

/** Signals, not advice on whether to go (AST-4). */
export function tripMessage(trip: DueTripRow, signals: TripSignals): Message {
  const place = destinationName(trip);
  const district = districtName(trip.district);
  return {
    title: { en: `Before you leave for ${place.en}`, hi: `${place.hi} निकलने से पहले` },
    body: {
      en: shorten(
        `${district.en} district now. Warnings: ${signals.warnings.en}. Roads: ` +
          `${signals.roads.en}. Weather: ${signals.weather.en}. Tap for the full check.`,
      ),
      hi: shorten(
        `${district.hi} ज़िला, अभी। चेतावनियाँ: ${signals.warnings.hi}। सड़कें: ` +
          `${signals.roads.hi}। मौसम: ${signals.weather.hi}। पूरी जाँच के लिए टैप करें।`,
      ),
    },
  };
}
