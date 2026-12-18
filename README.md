# CVSZ Connect

CVSZ Connect is a mobile-first member application and Registrar portal for the Council of Veterinary Surgeons of Zimbabwe.

## Technology

- React and TypeScript
- TanStack Start and Vite
- Tailwind CSS
- Nitro, configured for Vercel deployments

Member and Registrar records are loaded from Supabase. Member sign-in uses the phone digits as a synthetic email address (`263785323166@cvsz.member.invalid`) and a six-digit PIN as the Supabase password. New Auth users are created server-side with email confirmation enabled, so Supabase does not attempt to send mail to the synthetic address; this requires `SUPABASE_SERVICE_ROLE_KEY` to be configured on the server. The required saved contact email is separate from the login. Existing accounts using the former `member-<digits>@accounts.cvsz.invalid` alias remain supported. Registration verifies the contact email with a server-generated one-time code before PIN creation.

Anyone with a mobile number can register with their name, contact email, province, and active registration category. The browser can suggest the province from device location after permission is granted; coordinates are matched locally against the bundled Zimbabwe boundary data and are not sent to a geocoding service. Users outside Zimbabwe are suggested “Diaspora,” and can change the selection manually. Browser geolocation requires a secure context (HTTPS, or localhost during local development); otherwise the province can be selected manually. Supabase assigns the next available CVSZ registration number and activates the membership immediately. Members must add their full name and National ID No. to their profile before the annual subscription payment button is enabled. A server-generated email OTP must be verified before PIN creation; codes expire after 10 minutes and support a limited resend and attempt rate.

Zimbabwe province boundaries are from geoBoundaries (ZWE ADM1, 2020), licensed under CC BY 3.0 IGO. The source and attribution for `public/data/zimbabwe-provinces.geojson` are recorded here.

## Local development

Install dependencies and start the development server:

```sh
npm install
npm run dev
```

Vite listens on port `8080` and binds to all network interfaces so the app can be previewed from another device on the same network.

## Validation

```sh
npm test
npm run lint
npm run build
```

## Supabase setup

Apply `supabase/schema.sql` to the Supabase project before deploying. It creates the tables, row-level security policies, storage bucket, and RPCs used by the app. It does not create fictional members, payments, or community records. The registration and community category tables start empty; add Council-approved categories before opening registration. The mandatory annual subscription defaults to USD 150 and can be changed by authorized staff. Assign the initial staff role to a trusted Auth user through the SQL Editor.

Configure these public variables for the Vite app:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Configure these variables only in the server runtime for Paynow and trusted database operations:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PAYNOW_INTEGRATION_ID`
- `PAYNOW_INTEGRATION_KEY`
- `APP_BASE_URL`
- `ADMIN_PORTAL_PIN`
- `ADMIN_PORTAL_EMAIL`

Configure the SMSPoP variables on the app server for SMS-only campaigns, and
on the PHP host for Payment Notifications/Welcome Messages:

- `SMSPOP_API_TOKEN`
- `SMSPOP_SENDER_ID`

Use an approved SMSPoP sender ID; the token label is not necessarily the sender ID.

The `emailer` directory contains the PHP endpoint to upload to the document root
for `emailer.cvsz.co.zw`. Configure `EMAILER_API_TOKEN` on both the PHP host and
the app server with the same long random value. The PHP host defaults to
`notify@cvsz.co.zw` as the From address; set `EMAILER_FROM_ADDRESS` only to
override it. Configure `EMAILER_FROM_NAME` if desired, and ensure the host has
a working `mail()` transport. The app-server `EMAILER_API_URL` defaults
to `https://emailer.cvsz.co.zw/index.php`. Email campaigns, payment receipts,
renewal reminders, practice status updates, and comments on member community
posts use this endpoint. PHP-triggered SMS is enabled only for Payment
Notifications and Welcome Messages; payment receipts use the idempotent
payment-notification flow. Email delivery status records require applying the
updated `supabase/schema.sql`.

The email API uses a bearer token because its public URL must not be usable by
anonymous callers to send mail. Keep that token on the app server and PHP host
only. The PHP API's success response means the host accepted the message; it
does not guarantee inbox delivery. Configure SPF/DKIM and check mail logs.
The Registrar Settings page's Integrations tab reports whether required variable
names are present without exposing their values. See `.env.example` for the
expected local configuration names.

`ADMIN_PORTAL_PIN` is the six-digit PIN used only by the Registrar portal.
`ADMIN_PORTAL_EMAIL` is the email used for the Registrar's Supabase Auth account;
it is not shown or requested in the admin login screen.

`APP_BASE_URL` is used to derive the Paynow return and result URLs. Set
`PAYNOW_RETURN_URL` and `PAYNOW_RESULT_URL` only if you need to override the
defaults (`/app/payments` and `/api/paynow-result`).

Never prefix privileged credentials with `VITE_`. For Vercel deployments, configure server-only variables in the project settings; the local `.env` file is ignored by Git.

Paynow EcoCash requests are initiated server-side using the member's registered
Econet number and saved contact email. The member approves the USSD prompt;
the app verifies status through Paynow's signed result endpoint or poll URL
before updating the payment record. SMSPoP is used server-side for admin
campaigns and payment-confirmation texts. Its API requires a sender ID, which
may be an approved sender or the shared API sender made available by SMSPoP.
Configure the appropriate value as `SMSPOP_SENDER_ID`. Use the deployed HTTPS
app URL for `APP_BASE_URL`.

The SMSPoP token and Paynow key previously shared during setup must be revoked
and replaced before live use. Store the replacement values only in server
environment variables; never commit them or expose them through `VITE_`
variables. No phone ownership verification is performed by the
browser-generated onboarding code.
