# Team Chat Push Notification Fix (v7)

Updated files:
- app/messages/route.ts
- lib/services/notification-service.ts
- app/dashboard-client.tsx

What changed:
1. Saving a Team Chat message now creates notifications for every active internal team member except the sender.
2. Client accounts are excluded from agency Team Chat notifications.
3. Team Chat uses notification type "message" and deep-links to /#/chat.
4. Mobile push is attempted when the recipient has notifyMobilePush enabled and a stored FCM token.
5. Notification failures never make an already-saved chat message fail.
6. Chat notifications use the Team Chat icon and clicking an in-app chat notification opens Team Chat.

Important for real iPhone/Android background push:
The Firebase web config and Firebase Admin credentials still have to be configured in the hosted Cloudflare Worker.
Required public Firebase variables:
- NEXT_PUBLIC_FIREBASE_API_KEY
- NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
- NEXT_PUBLIC_FIREBASE_PROJECT_ID
- NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
- NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
- NEXT_PUBLIC_FIREBASE_APP_ID
- NEXT_PUBLIC_FIREBASE_VAPID_KEY

Required server-side Firebase credentials:
- FIREBASE_PROJECT_ID
- FIREBASE_CLIENT_EMAIL
- FIREBASE_PRIVATE_KEY

After changing source code, rebuild and redeploy:
npm run build
npx wrangler deploy
