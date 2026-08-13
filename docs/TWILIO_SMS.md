# Twilio calendar SMS configuration

Calendar SMS notifications are sent after an event is created, rescheduled, or
cancelled. Recipients are deduplicated and include workspace administrators,
selected attendees, the employee assigned to the linked project, and the linked
client when a valid phone number is available.

Configure these **server-only** runtime values locally and in the Sites hosting
environment:

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+15551234567
```

Never expose these values with a `NEXT_PUBLIC_` prefix or commit them to source
control. Phone numbers should be stored in E.164 format (for example,
`+212612345678`). Moroccan local numbers beginning with `0` are normalized to
the `+212` country code automatically.

If the credentials are absent, calendar operations continue normally and SMS
delivery is skipped. If Twilio rejects an individual message, the event remains
saved and delivery results are isolated per recipient.
