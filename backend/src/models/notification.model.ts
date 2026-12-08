import type {
  NotificationChannel,
  NotificationReach,
  NotificationTopic,
} from '../types/notification.js';
import type { DeviceLanguage, DevicePlatform } from './device.model.js';

export const NOTIFICATIONS_TABLE = 'notifications';

export interface LocalisedText {
  en: string;
  hi: string;
}

/** One thing to tell people. `dedupeKey` names what it is about, so it is told once. */
export interface NewNotification {
  dedupeKey: string;
  topic: NotificationTopic;
  reach: NotificationReach;
  /** Empty: the whole state. */
  areaIds: number[];
  trip: { destination: string; departsAt: string } | null;
  /** Lower is sent first. */
  rank: number;
  channel: NotificationChannel;
  title: LocalisedText;
  body: LocalisedText;
  /** Read by the app to decide what a tap opens. */
  data: Record<string, string | number>;
  /** UTC `YYYY-MM-DD HH:MM:SS`. */
  expiresAt: string;
}

/** A notification a sender has claimed, with how far it had got. */
export interface ClaimedNotificationRow {
  id: number;
  dedupe_key: string;
  topic: NotificationTopic;
  channel: NotificationChannel;
  title_en: string;
  title_hi: string;
  body_en: string;
  body_hi: string;
  data: Record<string, string | number>;
  expires_at: string;
  last_device_id: number;
  accepted: number;
  failed_attempts: number;
}

export interface RecipientRow {
  id: number;
  token: string;
  platform: DevicePlatform;
  language: DeviceLanguage;
  /** Registered by an app older than notification choices: it only has the `alerts` channel. */
  is_legacy: boolean;
}

export interface DistrictName {
  id: number;
  slug: string;
  name_en: string;
  name_hi: string | null;
}

/** A warning nobody has been told about. `districts` is empty for a state-wide one. */
export interface UnannouncedWarningRow {
  id: number;
  headline: string;
  authority: string;
  severity: string;
  expires_at: string | null;
  districts: DistrictName[];
}

export interface UnannouncedEarthquakeRow {
  id: number;
  magnitude: string;
  depth_km: string | null;
  place: string;
  occurred_at: string;
}

export interface UnannouncedClosureRow {
  id: number;
  road_name: string;
  km_markers: string | null;
  closed_at: string;
  district: DistrictName;
}

/** A district with satellite detections nobody has been told about. */
export interface UnannouncedFireRow {
  latest_id: number;
  detections: number;
  district: DistrictName;
}

/** Everyone leaving for one place at one time shares one briefing. */
export interface DueTripRow {
  destination: string;
  departs_at: string;
  district: DistrictName;
}
