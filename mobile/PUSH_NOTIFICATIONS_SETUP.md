# Push notifications: one-time setup

The code is complete on both sides (`project/modules/notifications.md`). Android delivery has
never worked, because no Android build up to the 1.0.2 (9) of 5 December contained Firebase's app
file. A production Android build now stops without it.

Use a Google account that belongs to the company, not a person. If the project is handed over
later, add the new owner to this same Firebase project. Never create a second one: every phone
would then need an app update before it got notifications again.

## 1. Firebase (Android)

1. <https://console.firebase.google.com> → **Create a project** → name it `Pahad Pulse`. Turn
   **Google Analytics off**: the privacy policy says the app has no analytics.
2. **Add app → Android**. Package name: `com.pahadpulse.ck`. Leave the SHA-1 empty. (Builds up
   to 10 December 2026 used `in.pahadpulse.app`; keep that app in the project too.)
3. Download `google-services.json` and put it at `mobile/google-services.json`. It holds public
   identifiers, not a secret. Skip the remaining steps Firebase shows.
4. **Project settings → Service accounts → Generate new private key.** This file **is a secret**:
   never put it in the repository, chat or email.

## 2. Expo

1. <https://expo.dev> → `wtsolutions5s-team` → `wt-it-solutions` → **Credentials → Android →
   `com.pahadpulse.ck`**.
2. **FCM V1 service account key → Add** → upload the private key from step 4 above.
3. Delete the downloaded key, or keep it in the company's password manager.

## 3. Protect sending (recommended)

On expo.dev, turn on **Enhanced security for push notifications** and create an access token. Put
it in the API's `.env` on the server as `EXPO_ACCESS_TOKEN`, then deploy the API. Without it,
anyone who learned a phone's token could send it a message that looks like ours.

Set the token on the server before turning the option on, or sending stops.

## 4. iOS

`npx eas-cli@latest credentials --platform ios` → `in.pahadpulse.app` → **Push Notifications** →
generate or upload the APNs key.

## 5. Check on a real phone

Install the new build, then:

1. **Settings → Notifications** → turn on → allow. The switch must stay on.
2. At <https://expo.dev/notifications>, send a test to the phone's token with channel `alerts`.
   Check it with the app open, in the background and closed. The token is the newest row of
   `device_tokens` on the server.
3. Turn notifications off. The row must be gone.

| Problem | Cause |
| --- | --- |
| "Could not turn on notifications" on every phone | the build has no, or the wrong, `google-services.json` |
| `MismatchSenderId` in the API log | the key on Expo is from a different Firebase project |
| `InvalidCredentials` in the API log | no FCM key (Android) or APNs key (iOS) on Expo |
| Sent, but nothing appears on Android | the message names a channel the app does not create |
