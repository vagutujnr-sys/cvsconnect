# Production readiness

## Credentials

Provider credentials that were previously recorded in this file have been removed. Treat them as compromised: revoke and rotate the Paynow integration key and SMSPoP API token before enabling live services. Configure replacement values only as server environment variables; never commit them or expose them through `VITE_` variables.

## Server environment

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PAYNOW_INTEGRATION_ID`
- `PAYNOW_INTEGRATION_KEY`
- `APP_BASE_URL`
- `SMSPOP_API_TOKEN`
- `SMSPOP_SENDER_ID`

Use the production HTTPS app URL for `APP_BASE_URL`. SMSPoP's campaign API requires a sender ID. If using SMSPoP's shared sender, confirm the API sender value with their support and set it as `SMSPOP_SENDER_ID`.

## Launch checks

- Apply `supabase/schema.sql` to the Supabase project.
- Configure and verify the Council annual fee and active registration categories.
- Confirm Paynow EcoCash mobile payments and result callbacks in the provider's test environment before accepting live payments.
- Send a test SMS to an authorized, consenting number and verify the campaign result in the admin portal.
- Check that payment records and member subscription dates update only after a signed Paynow confirmation.
- Verify registration and sign-in on both desktop and mobile before opening the application to members.
`

* the Github Link for this project
- https://github.com/vagutujnr-sys/cvsconnect.git