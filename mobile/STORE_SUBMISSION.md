# Pahad Pulse — Google Play and App Store submission guide

Prepared 29 October 2026 for Android **1.0.1** (`versionCode` 8) and iOS **1.0.2** (build 8).
iOS is 1.0.2 because App Store Connect had already approved a 1.0.1; Apple closes a version
once it is approved, so each release needs a higher version number there.
Store text (§2, §3.6, §4.6) revised 2 December 2026 against the App Review Guidelines of
16 October 2026. Policies change; re-check the linked official pages before each submission.

The aim is a first-time acceptance on both stores. Most rejections of an app like this come
from three things: looking like a government app, a store listing that does not match the app,
and a broken privacy-policy link. Each is handled below.

---

## 0. Fix before you submit anything

| # | Blocker | Status on 29 Oct 2026 | What to do |
|---|---|---|---|
| 0.1 | Website, **`/privacy`** and **`/support`** must open, or both stores reject the app. | Done 2 Dec 2026 — the site runs on the droplet beside the API (`project/operations.md`) | Open both links on a phone on mobile data on the day you submit. |
| 0.2 | Privacy policy and support pages list `admin@wtsolutions.cc` as the contact. The product is attributed to Pahad Pulse alone, and a reviewer comparing the developer name with that address may ask who the developer is. | Decide | Create `support@pahadpulse.live` (needs a mailbox on the domain; DNS is at GoDaddy) and use it on both pages and in both consoles. |
| 0.3 | Mac disk space (~2 GB free). An Xcode archive needs 6–8 GB. | Blocks iOS | Free space (npm/Expo/pnpm caches, old simulators, old Xcode archives) before **Product → Archive**. |
| 0.4 | Installed copies of older builds call the suspended Render server and show no data. | Fixed by this release | Ship Android 1.0.1 (8) and iOS 1.0.2 (8) promptly. A reviewer testing an older TestFlight or internal build would see an empty app. |

---

## 1. How Pahad Pulse must present itself (both stores)

Pahad Pulse is an **independent, free, non-commercial platform** that showcases information
already published openly online. It is **not** made by, for or on behalf of any government, and
must never look like it is. Both stores reject apps that imply government affiliation without authorisation
(Google Play *Misleading Claims* and *Government apps* requirements; Apple guidelines 5.2.1 and
2.3).

**Always**
- Say "independent" and name the sources (IMD, NDMA SACHET, PWD Uttarakhand, Open-Meteo, USGS,
  NASA FIRMS, GDACS, Census) in the store description.
- Keep the in-app disclaimer — already present in the app under **About / Credits** ("An
  independent platform … not a government application … not affiliated with, endorsed by, or
  operated by the Government of Uttarakhand, the Government of India or any of their
  departments").
- Keep every figure linked to the department that published it (already true in the app).
- State that the app does not issue official warnings and that users should follow the issuing
  authority for safety decisions.

**Never** — in the name, icon, screenshots, description, keywords or release notes
- "Official", "Govt", "Government of Uttarakhand", "Uttarakhand Government", "Sarkar",
  "Ministry", "Department".
- The Ashoka emblem, the Uttarakhand state emblem, any department logo, or a tricolour styled
  as an official seal.
- Screenshots of department websites.
- The developer name or contact email of anyone other than Pahad Pulse.

**Road closures** come from PWD Uttarakhand's public road-closure dashboard. PWD's website
policy allows reproduction with permission, and that permission is held in writing. Say only
that in the private reviewer notes (§3.6, §4.6) — it answers Apple 5.2.2 ("Authorization must be
provided upon request"). Never mention who approved it, and never mention it in public listing
text: either would read as a government endorsement or partnership.

---

## 2. Shared store text

### 2.1 Names and short texts

| Field | Limit | Text |
|---|---|---|
| App name (Play title / App Store name) | 30 | `Pahad Pulse` |
| App Store subtitle | 30 | `Uttarakhand Weather & Roads` (27) |
| Play short description | 80 | `Independent app for Uttarakhand weather, alerts, roads and district data.` (75) |
| App Store promotional text | 170 | `Weather, road closures, alerts and district facts for Uttarakhand in one free app, built on publicly available data, with the source shown for every figure.` (156) |
| App Store keywords | 100 | `char,dham,yatra,kedarnath,badrinath,dehradun,nainital,rishikesh,landslide,rain,alert,aqi,earthquake` (99) |

Keywords skip every word already in the name and subtitle (Pahad, Pulse, Uttarakhand, Weather,
Roads): the App Store indexes those fields together and matches across them, so `kedarnath` here
plus `Weather` in the subtitle answers "kedarnath weather", and `char,dham,yatra` answers "char
dham yatra". Every place named is a Trip Check destination in the app (guideline 2.3.7: keywords
must describe the app). Never add "government", "official", "sarkari" or another app's name.

### 2.2 Full description (use on both stores)

```
Weather, road closures, alerts and district facts for Uttarakhand, in one clear and free app.

Pahad Pulse brings together information that is already published openly online, puts it on a map and on simple screens, and shows you where every figure comes from. No searching across a dozen websites, no account and no ads.

WHAT YOU CAN DO
• Map: explore all 13 districts on a terrain map, with recent earthquakes, satellite fire detections and disaster events.
• Road closures: roads closed or partly open across the state, and roads reopened in the last day.
• Alerts: weather and disaster warnings for Uttarakhand, ordered by urgency, with optional notifications when a new one is issued.
• Weather and air quality for every district, with forecasts.
• Trip Check: choose a place and a date (Kedarnath, Badrinath, Nainital, Rishikesh, Auli or anywhere else) and see the warnings, rain forecast, road closures, mobile signal and who to call for that day.
• Travel: Char Dham and other popular destinations, with practical links.
• District profiles: population, literacy, internet speed, tourism and more, and districts compared side by side.
• Ask Pahad Pulse: type a question such as "weather in Almora" and get the answer with its source.
• English and Hindi, light and dark themes, and recently loaded data stays available when the signal drops.

EVERY FIGURE HAS A SOURCE
Each screen names who published the data, the date it describes and how fresh it is, with a link to the original. Sources include the India Meteorological Department (IMD), NDMA SACHET, PWD Uttarakhand, the Census of India, Open-Meteo, USGS, NASA FIRMS and GDACS.

AN INDEPENDENT APP
Pahad Pulse is independent and non-commercial. It is not affiliated with, endorsed by or operated by any government body. It does not issue warnings of its own: for safety decisions, always follow the authority that issued the warning, linked in the app.

PRIVACY
No account, no ads, no tracking. Notifications are optional; if you turn them on, the app stores only a notification token, your platform and your language. Privacy policy: https://www.pahadpulse.live/privacy
```

### 2.3 Release notes for this release (Android 1.0.1 (8), iOS 1.0.2 (8))

Play limit 500 characters; App Store "What's New" 4,000. Use the same text:

```
• Road closures: see roads closed or partly open across Uttarakhand, and roads reopened in the last day, as published by PWD Uttarakhand.
• Faster, more reliable data from our new servers in India.
• Updated figures: literacy rate from PLFS 2025, and internet speed in every district for July to September 2026.
• Satellite fire detections on the map, updated every 30 minutes.
• The map now loads a fixed, verified version of its mapping library.
• Fix: source links are always shown.
```

Hindi (Play allows per-language notes; add if you publish a Hindi listing):

```
• सड़कें बंद: पूरे उत्तराखण्ड में बंद या आंशिक रूप से खुली सड़कें, और पिछले एक दिन में खुली सड़कें, PWD उत्तराखण्ड की प्रकाशित जानकारी के अनुसार।
• तेज़ और भरोसेमंद डेटा, भारत में स्थित हमारे नए सर्वर से।
• नए आँकड़े: PLFS 2025 की साक्षरता दर, और जुलाई से सितंबर 2026 तक हर ज़िले की इंटरनेट स्पीड।
• मानचित्र पर उपग्रह से मिली आग की जानकारी, हर 30 मिनट में अपडेट।
• मानचित्र अब अपनी मैपिंग लाइब्रेरी का तय और सत्यापित संस्करण लोड करता है।
• सुधार: स्रोत लिंक हमेशा दिखते हैं।
```

### 2.4 URLs

| Field | URL |
|---|---|
| Privacy policy | `https://www.pahadpulse.live/privacy` (must open — see §0.1) |
| Support | `https://www.pahadpulse.live/support` |
| Marketing / website | `https://www.pahadpulse.live` |
| Contact email | `support@pahadpulse.live` once created (§0.2) |

---

## 3. Google Play

### 3.1 Technical requirements (checked against this build)

| Requirement | This app |
|---|---|
| Target API **36** (Android 16) for new apps and updates since **31 Aug 2026** | ✅ `targetSdk 36`, `compileSdk 36` (React Native 0.86) |
| Android App Bundle (.aab) | ✅ EAS `production` profile |
| Signed with the registered upload key | ✅ verified: SHA-256 `62:6B:34:7E:…:80:11` (`pahadpulse-upload.jks`) |
| `versionCode` higher than every uploaded build | ✅ 8 (skip the unused 7) |
| Package | ✅ `in.pahadpulse.app` |
| No unneeded sensitive permissions | ✅ location, "display over other apps" and storage are blocked in `app.config.ts` |

**Permissions the app requests** — check the list in Play Console → **App bundle explorer** after
upload. It should be limited to: `INTERNET`, `ACCESS_NETWORK_STATE`, `VIBRATE`,
`POST_NOTIFICATIONS`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED` and Firebase messaging
(`com.google.android.c2dm.permission.RECEIVE`). If `com.google.android.gms.permission.AD_ID`
appears, answer the Advertising ID question as below rather than ignoring it.

### 3.2 Developer account

- **Personal account created after 13 Nov 2023:** production access needs a **closed test with
  at least 12 testers opted in for 14 consecutive days**. Internal testing does not count. Ask
  testers to actually open the app during those days; Google asks about tester feedback when you
  apply.
- **Organisation account:** the rule does not apply. If Pahad Pulse is already live in
  production, it does not apply either.
- Developer name shown on Play: **Pahad Pulse**. Keep the developer email and website consistent
  with §2.4.

### 3.3 Play Console → App content (Policy → App content)

| Declaration | Answer |
|---|---|
| **Privacy policy** | `https://www.pahadpulse.live/privacy` |
| **Ads** | No, the app does not contain ads |
| **App access** | All functionality is available without special access (no login) |
| **Content rating** (IARC questionnaire) | Category: *Reference, News, or Educational*. No violence, sexual content, profanity, drugs, gambling or user-generated content; no sharing of location; no user interaction. Expected rating: Everyone / 3+ |
| **Target audience** | **18 and over** (or 13+). Do **not** include under-13 age groups — that brings in the Families policy and its extra requirements |
| **News app** | **No.** It shows data and alerts, not editorial news. Answering yes triggers the news-publisher requirements |
| **Government apps** | **No** — not developed by or on behalf of a government |
| **Financial features** | None |
| **Health apps** | None |
| **Advertising ID** | No, the app does not use an advertising ID (if Play detects `AD_ID` in the manifest, say it comes from a library and is not used, or remove the permission) |
| **Data safety** | See §3.4 |

### 3.4 Data safety form

The app has no accounts, analytics, ads or crash-reporting SDKs. The server does not log IP
addresses. The only data stored is what a device sends when the user turns on alerts.

- **Does your app collect or share any of the required user data types?** Yes (one type).
- **Is all collected data encrypted in transit?** Yes (HTTPS only).
- **Do you provide a way for users to request that their data be deleted?** Yes — turning off
  alerts in the app deletes the token from the server.

| Data type | Collected | Shared | Optional | Purpose |
|---|---|---|---|---|
| **Device or other IDs** (push notification token) | Yes | No* | Yes — only if the user turns on alerts | App functionality |

\* Firebase Cloud Messaging and Expo deliver the notifications as service providers on our
behalf; Google's definition of "sharing" excludes service providers.

Everything else — location, personal info, contacts, photos, files, app activity, browsing
history, diagnostics — **Not collected**. Followed districts, language and theme stay on the
device and are never sent.

### 3.5 Store listing assets

| Asset | Requirement |
|---|---|
| App icon | 512 × 512 PNG, 32-bit, ≤ 1 MB |
| Feature graphic | 1024 × 500 JPG/PNG, no alpha. Show the app on a phone with the name — no emblems, no "official" |
| Phone screenshots | 2–8, 16:9 or 9:16, each side 320–3840 px. Suggested order: Today, Map, Road closures, Alerts, District detail, Trip Check |
| Category | **Weather** (closest Play category to the app's main use). Tags: Weather, Travel & Local |
| Contact details | Email (required), website `https://www.pahadpulse.live` |

Screenshots must be of the real app with real data. Do not add text such as "Official app",
"Govt approved" or "#1".

### 3.6 Reviewer notes (Play: **App content → App access → Instructions**, or the release notes field for reviewers if offered)

```
Pahad Pulse is an independent, free, non-commercial app about Uttarakhand, India. It is not a government app and is not affiliated with any government body; the app says so under More > Data and technology.

The app presents information that its publishers make openly available online: weather and air quality (Open-Meteo), weather and disaster alerts (IMD, NDMA SACHET), earthquakes (USGS), satellite fire detections (NASA FIRMS), disaster events (GDACS), district statistics (Census of India and published state statistics) and road closures (PWD Uttarakhand's public road-closure dashboard). Every screen names its source and links to the original. PWD's website policy allows its material to be reproduced with permission; we hold that permission in writing.

Beyond the source websites, the app offers an interactive terrain map with live layers, followed districts, optional alert notifications, Trip Check (warnings, rain forecast, road closures and mobile signal for a place on a chosen date), district comparisons, a question box that finds answers in the app's data, offline access to recently loaded data, and a full Hindi interface.

The Schemes and Budget screens are information only, with links to each programme's own website. The app takes no applications, payments or personal details.

No account or login is needed. Notifications are optional and are requested only when the user chooses to turn them on. The app does not request location, camera, photos or tracking.

New in 1.0.2: the app connects to our new servers in India; road closures from PWD Uttarakhand are shown; the map loads a pinned, integrity-checked version of its mapping library; source links are always visible.
```

### 3.7 Releasing

1. Upload `app-release.aab` 1.0.1 (8) to **Closed testing** first if §3.2 applies, otherwise
   **Production**.
2. Paste the release notes from §2.3.
3. Use **staged rollout** at 20% for one or two days, check **Android vitals** for crashes,
   then raise to 100%.
4. Review usually takes 1–7 days. If rejected, the email names the policy — fix that one item
   and reply through the **Policy status** page rather than re-uploading blindly.

---

## 4. Apple App Store

### 4.1 Technical requirements

| Requirement | This app |
|---|---|
| Built with **Xcode 26 and the iOS 26 SDK** (required for uploads since 28 Apr 2026) | Archive with Xcode 26.x |
| Bundle ID | ✅ `in.pahadpulse.app` |
| Version / build | ✅ 1.0.2 (8) — 1.0.1 is already approved, so it cannot take new builds |
| Privacy manifest `PrivacyInfo.xcprivacy` with required-reason API declarations | ✅ generated by prebuild (file timestamp, UserDefaults, system boot time) |
| Export compliance | ✅ `ITSAppUsesNonExemptEncryption = false` — no encryption question at upload |
| iPhone only | ✅ `supportsTablet: false` — no iPad screenshots needed |
| No sign-in, so no Sign in with Apple and no account deletion requirement | ✅ |

**Archive steps:** `open mobile/ios/PahadPulse.xcworkspace` → destination **Any iOS Device
(arm64)** → **Product → Archive** → Organizer → check **1.0.2 (8)** → **Distribute App → App
Store Connect**. `ios/.xcode.env.local` must point at Node 24 (it does).

### 4.2 App Store Connect → App information

| Field | Value |
|---|---|
| Name / subtitle | §2.1 |
| Primary category | **Reference** |
| Secondary category | **Weather** |
| Content rights | "Yes, it contains, shows or accesses third-party content, and I have the necessary rights" — public data used under its publishers' terms, road closures with written permission |
| Age rating | Answer the updated questionnaire: **None** for every content type; no user-generated content, no messaging, no web browsing beyond links to source pages, no gambling, no medical/treatment information. Expected **4+** |

### 4.3 App Privacy (nutrition label)

- **Data used to track you:** None.
- **Data linked to you:** None.
- **Data not linked to you:** **Identifiers → Device ID** (the push notification token), purpose
  **App Functionality**. Collected only when the user turns on alerts.

Everything else — location, contact info, usage data, diagnostics — **not collected**.

### 4.4 Version page

| Field | Value |
|---|---|
| Promotional text, description, keywords | §2.1, §2.2 |
| What's New | §2.3 |
| Support URL / Marketing URL / Privacy policy URL | §2.4 |
| Screenshots | **6.9-inch** iPhone (1320 × 2868 or 1290 × 2796) required, 1–10 images; same order as Play |
| Copyright | `2026 Pahad Pulse` |

### 4.5 Availability and EU

Under the EU Digital Services Act, apps sold in the EU must declare **trader status** and, if a
trader, publish an address and phone number on the product page. Pahad Pulse is free and
non-commercial; the simplest path is to **set availability to India** (plus any non-EU
countries you want) and leave the EU out. Add the EU later once you decide on trader status.

### 4.6 App Review information

- **Sign-in required:** No.
- **Contact:** a team member's name, phone and the §2.4 email.
- **Notes** (paste):

```
Pahad Pulse is an independent, free, non-commercial app about Uttarakhand, India. It is not a government app and is not affiliated with any government body; the app says so under More > Data and technology.

The app presents information that its publishers make openly available online: weather and air quality (Open-Meteo), weather and disaster alerts (IMD, NDMA SACHET), earthquakes (USGS), satellite fire detections (NASA FIRMS), disaster events (GDACS), district statistics (Census of India and published state statistics) and road closures (PWD Uttarakhand's public road-closure dashboard). Every screen names its source and links to the original. PWD's website policy allows its material to be reproduced with permission; we hold that permission in writing.

Beyond the source websites, the app offers an interactive terrain map with live layers, followed districts, optional alert notifications, Trip Check (warnings, rain forecast, road closures and mobile signal for a place on a chosen date), district comparisons, a question box that finds answers in the app's data, offline access to recently loaded data, and a full Hindi interface.

The Schemes and Budget screens are information only, with links to each programme's own website. The app takes no applications, payments or personal details.

No account or login is needed. Notifications are optional and are requested only when the user chooses to turn them on. The app does not request location, camera, photos or tracking.

New in 1.0.2: the app connects to our new servers in India; road closures from PWD Uttarakhand are shown; the map loads a pinned, integrity-checked version of its mapping library; source links are always visible.
```

- **Attachment:** the PWD permission (PDF), **only if** it reads as a plain permission to
  reproduce material. If it presents Pahad Pulse as a government project or partnership, attach
  nothing and send it only if App Review asks (5.2.2 allows "upon request").

### 4.7 Guidelines this app is most likely to be checked against

| Guideline | Risk | How the app meets it |
|---|---|---|
| 2.3 Accurate metadata | Listing promising more than the app does | Description lists only features that exist; screenshots from the real app |
| 4.2 Minimum functionality | "Repackaged website" or "collection of links" | Native map, district following, alert notifications, offline data, Trip Check, Hindi — say so in the description |
| 4.5.4 Push notifications | Notifications required, or used for marketing | Optional, opt-in, alerts only, never promotions |
| 5.1.1 Privacy | Privacy link missing in app or console | Link in Settings and in App Store Connect — **must open** (§0.1) |
| 5.2.1 / 5.2.2 Third-party content | Implying official status; no permission for content | Independent disclaimer; sources linked; PWD permission held and attached or sent on request (§4.6) |

---

## 5. Common rejection reasons and the answer to each

| Rejection | Store | Prevention |
|---|---|---|
| Privacy policy URL broken or not reachable | Both | Fix §0.1; open the link on a phone on mobile data before submitting |
| Impersonation / misleading government affiliation | Both | §1 rules; disclaimer in description and app; no emblems |
| Data safety / App Privacy doesn't match the app | Both | §3.4 and §4.3 exactly as written |
| Broken functionality during review | Both | Submit only Android 1.0.1 (8) / iOS 1.0.2 (8) or later (old builds called the suspended server); confirm `https://api.pahadpulse.live/ready` returns `{"status":"ready"}` on the day |
| Metadata spam (keywords in title, emojis, "best", competitor names) | Both | Title is only `Pahad Pulse` |
| Unjustified permissions | Play | Location, overlay and storage are blocked |
| Target API too low | Play | `targetSdk 36` |
| Missing closed-testing period | Play (new personal accounts) | §3.2 |
| Old Xcode / SDK | Apple | Xcode 26 |
| "Invalid Pre-Release Train … closed for new build submissions" | Apple | The version number is already approved — raise `version` in `app.config.ts` (and `MARKETING_VERSION` / `CFBundleShortVersionString` in `ios/`) |
| "Upload Symbols Failed … dSYM for React / ReactNativeDependencies / hermesvm" | Apple | Warning only, not a rejection: React Native ships these frameworks prebuilt without debug symbols. The upload still succeeds |
| Content rights questioned | Apple | §4.2 content rights, §4.6 attachment |

---

## 6. Submission checklist

**Before either store**
- [x] Website live; `/privacy` and `/support` open (§0.1) — recheck on the day
- [ ] Support email decided and updated on the site and in both consoles (§0.2)
- [ ] `https://api.pahadpulse.live/ready` returns ready
- [ ] Screenshots captured from this release with live data, including Road closures
- [ ] Signed PWD permission saved as PDF

**Google Play**
- [ ] AAB 1.0.1 (8) uploaded; App bundle explorer permissions match §3.1
- [ ] All App content declarations answered (§3.3, §3.4)
- [ ] Store listing text, graphics and contact details (§2, §3.5)
- [ ] Reviewer instructions (§3.6)
- [ ] Release notes (§2.3), staged rollout

**App Store**
- [ ] Disk space freed; archive 1.0.2 (8) with Xcode 26; uploaded
- [ ] App information, age rating, content rights (§4.2)
- [ ] App Privacy (§4.3)
- [ ] Version page, screenshots, What's New (§4.4)
- [ ] Availability set (§4.5)
- [ ] Review notes and permission attachment (§4.6)

---

## Sources

- Google Play — [Requirements for apps that communicate government information](https://support.google.com/googleplay/android-developer/answer/9514050?hl=en)
- Google Play — [Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/18258653?hl=en) and [Deceptive Behavior](https://play.google.com/about/privacy-security-deception/deceptive-behavior/dishonest-behavior/)
- Google Play — [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en)
- Google Play — [App testing requirements for new personal developer accounts](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
- Target API 36 deadline (31 Aug 2026): [DEV Community](https://dev.to/dainyjose/google-play-requires-android-16-api-level-36-by-august-31-2026-react-native-migration-guide-1d51), [Orange OMA](https://orangeoma.zendesk.com/hc/en-us/articles/21001579350172-Google-Play-s-Target-API-level-requirements-for-2026) — confirm on Play Console's target API page
- Apple — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Apple — Xcode 26 / iOS 26 SDK required from 28 Apr 2026: [Apple Developer Forums](https://developer.apple.com/forums/thread/806141), [summary](https://ptkd.com/journal/app-store-xcode-26-sdk-requirement) — confirm on Apple's *Upcoming Requirements* page
- Google Play shows a government badge only for verified official apps: [TechCrunch](https://techcrunch.com/2024/05/02/google-will-now-show-labels-in-play-store-to-denote-official-government-apps)
