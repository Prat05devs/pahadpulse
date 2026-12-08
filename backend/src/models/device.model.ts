export const DEVICE_TOKENS_TABLE = 'device_tokens';
export const DEVICE_TRIPS_TABLE = 'device_trips';
export const PUSH_NOTIFICATION_TICKETS_TABLE = 'push_notification_tickets';

export type DevicePlatform = 'ios' | 'android';
export type DeviceLanguage = 'en' | 'hi';

/** A successful Expo ticket waiting for the provider handoff receipt. */
export interface PushNotificationTicketRow {
  ticket_id: string;
  device_token: string;
}
