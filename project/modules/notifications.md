# Module: `notifications`

| | |
|---|---|
| **Owner** | Pahad Pulse |
| **Status** | built; Android delivery needs the Firebase setup in `mobile/PUSH_NOTIFICATIONS_SETUP.md` |
| **Backend** | `src/services/notifications/`, `src/repositories/{device,notification,unannounced}.repository.ts`, `src/routes/devices.route.ts` |
| **Web** | none |
| **Mobile** | `src/features/notifications/` |

---

## 1. Purpose

Tells a phone about a new official warning, a highway closure, an earthquake, a satellite fire
detection, or the conditions at a destination shortly before the reader leaves for it. Some
kinds go to everyone who turned notifications on; the rest are each reader's choice.

## 2. Boundaries

**Owns**
- `device_tokens`, `device_trips`, `notifications`, `push_notification_tickets`
- who receives what, on which Android channel, in which words
- the send queue, retries and delivery receipts

**Does not own**
- the events. Warnings belong to `alerts`, closures to `roads`, earthquakes to `seismic`,
  detections to `wildfire`. This module reads what is new and never changes it.

## 3. Domain

### Who gets what

| Event | Reaches | Android channel |
|---|---|---|
| Extreme warning | everyone | `alerts` |
| Severe warning | everyone who covers the district | `alerts` |
| Moderate, minor or unrated warning | chose `warnings`, and covers the district | `warnings` |
| Earthquake, magnitude 5 or more | everyone | `earthquakes` |
| Earthquake, magnitude 4 to 4.9 | chose `earthquakes` | `earthquakes` |
| National or State Highway newly closed | chose `roads`, and covers the district | `roads` |
| Satellite fire detection | chose `fires`, and covers the district | `fires` |
| Trip briefing | phones with that saved departure | `trips` |

A phone covers the whole state, or the districts its reader follows. A saved trip adds its
district from 24 hours before departure to 24 hours after.

### Rules

| # | Rule |
|---|---|
| NTF-1 | Extreme and severe warnings, and earthquakes of magnitude 5 or more, cannot be switched off one by one. Turning notifications off, or muting the channel in Android, still works. |
| NTF-2 | Everything else is the reader's choice, by kind and by district. |
| NTF-3 | The phone holds the choices. Each registration is the whole of them and replaces what the server had. An empty district list means the whole state, never silence. |
| NTF-4 | An event is announced once. `notifications.dedupe_key` is unique, so a restart or a second pass cannot send it again. |
| NTF-5 | A trip briefing goes out 75 minutes before departure. It lists signals and never says whether to travel (AST-4). |
| NTF-6 | A warning keeps the authority's own headline (ALR-2) and names who issued it. The platform never appears to be the issuer (ALR-6). |
| NTF-7 | Delivery is best effort and the app says so (ALR-7). |
| NTF-8 | Turning notifications off deletes the phone's row and its trips. A trip is deleted a day after departure. |
| NTF-9 | A phone that registers without choices runs an older app. It gets every warning and fire notice on `alerts`, the only channel it has. |

## 4. Data

Migration `073-notification-system.sql`. The queue row carries the wording in both languages, its
reach, its expiry, and `last_device_id`, the point a send has reached. The old
`alerts.notified_at` and `fire_district_notices` are no longer read and stay for one release, so
the API can be rolled back.

## 5. API

| Method | Path | Body |
|---|---|---|
| POST | `/api/devices` | `token, platform, language, preferences?: { topics, districts \| null }, trips?: { destination, district, departsAt }[]` (at most 5, on a whole half-hour) |
| POST | `/api/devices/unregister` | `token` |
| GET | `/api/live` | none. `{ version, warningsCurrent }`, cached 20 s |

`/api/live` is how an open screen learns that something changed. `version` changes whenever the
warnings or closures being served change. The app and the website ask every two minutes or so and
re-read their content only when it differs. `warningsCurrent` is false once the NDMA feed has been
silent for 20 minutes; the app then says that warnings could not be checked instead of "none".

## 6. Sending

1. **Announce.** The scheduler turns new events into queue rows: warnings in the minute they are
   read, the rest on the routine lane.
2. **Deliver.** One worker takes the most urgent row, pages through matching phones and sends in
   batches of 100, at no more than 500 a second (Expo allows 600). A more urgent row overtakes.
   If the process stops, the next one continues from `last_device_id`.
3. **Receipts.** Checked after 15 minutes. A token that no longer exists is disabled.

Measured on 2026-12-08 with a stand-in for Expo: one lakh phones take 3.3 minutes at that rate,
about 8 seconds of it our own work; ten lakh take 33 minutes. Expo's limit is the ceiling, not
the server.

## 7. Failure modes

| Failure | Behaviour |
|---|---|
| Expo unreachable | the row waits with growing delays until it expires |
| A row waits over 15 minutes | `GET /health/feeds` answers 503 |
| Phone offline when a choice changes | kept on the phone, sent when the app is next opened online; the screen says so |
| Android app built without `google-services.json` | a production build stops |
| A channel the phone does not have | Android drops the notification silently, so `channels.ts` must create every channel in `types/notification.ts` (tested) |
