# CVSZ email API

Upload this folder's contents to the document root for `emailer.cvsz.co.zw`.
The endpoint is `https://emailer.cvsz.co.zw/index.php`; `logo.png` should be
available at `https://emailer.cvsz.co.zw/logo.png`.

The host must run PHP 8.1+ with the `mail()` function enabled and a working
outbound mail transport configured by the hosting provider. Configure these
environment variables in the PHP hosting control panel, not in this folder:

- `EMAILER_API_TOKEN`: required; the shared app/PHP bearer token
- `SMSPOP_API_TOKEN`: required only when sending SMS
- `SMSPOP_SENDER_ID`: required only when sending SMS; use the approved/shared sender ID

Optional email settings:

- `EMAILER_FROM_ADDRESS`: optional override; defaults to `notify@cvsz.co.zw`
- `EMAILER_FROM_NAME`: optional; defaults to `CVSZ`
- `EMAILER_LOGO_URL`: optional; defaults to `https://emailer.cvsz.co.zw/logo.png`

The endpoint reads these exact environment variables: `EMAILER_API_TOKEN`,
`SMSPOP_API_TOKEN`, `SMSPOP_SENDER_ID`, `EMAILER_FROM_ADDRESS`,
`EMAILER_FROM_NAME`, and `EMAILER_LOGO_URL`. Configure the SMSPoP token and
sender ID in this PHP host as well as the CVSZ app's server environment. The
CVSZ app server must use the same `EMAILER_API_TOKEN`. Requests from the app
use `X-Emailer-Token: <token>` so Apache/FastCGI hosts that strip the standard
`Authorization` header can still authenticate them. The endpoint also accepts
`Authorization: Bearer <token>` for compatible clients. Both headers are
server-to-server credentials; configure them as protected environment values,
not in source files.

The supplied `.htaccess` forwards the `Authorization` header to PHP on Apache
hosts that otherwise omit it from PHP request variables. Keep token validation
enabled; the endpoint is publicly reachable and removing it would allow
unsolicited email (and potentially SMS) through the service.

```json
{
  "to": "member@example.org",
  "name": "Member name",
  "subject": "CVSZ notification",
  "body": "The message text",
  "phone": "0771234567",
  "send_sms": true
}
```

The API constructs an HTML email, escapes message content, includes the CVSZ
logo, and sends an SMS to the supplied phone only when `send_sms` is explicitly
true. The app enables this for Payment Notifications and Welcome Messages only;
other email notifications remain email-only. Its JSON response reports email
and SMS acceptance independently. It accepts POST only
and does not expose mail or SMS credentials. A `sent` status means the
provider/host accepted the message; it does not confirm delivery to the inbox
or handset. Configure SPF/DKIM and check provider logs.

Email verification uses the same endpoint with a dedicated template; it never
sends SMS:

```json
{
  "to": "member@example.org",
  "name": "Member",
  "subject": "Your CVSZ verification code",
  "body": "Use the verification code below to continue.",
  "send_sms": false,
  "template": "verification",
  "verification_code": "123456"
}
```

The app generates and verifies the one-time code on the server. It expires
after 10 minutes, allows up to five verification attempts, and limits
verification email requests to three per phone number and email address per
15-minute window, with a one-minute resend cooldown. Apply the OTP table and
RPC changes in `supabase/schema.sql` before deploying this flow.
