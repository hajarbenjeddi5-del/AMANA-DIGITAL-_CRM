# Firebase Cloud Messaging configuration

In-app notifications work without Firebase. To enable browser and mobile push delivery, configure these hosted runtime variables in the Sites environment:

## Public web app settings

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_VAPID_KEY`

## Server-only service account settings

- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` (PEM value; escaped newlines are supported)

Never commit the actual values. The notification configuration endpoint only returns the public web app settings to authenticated users. Service-account values remain server-only.
