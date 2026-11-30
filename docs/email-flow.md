# Email notification flow

Email notifications use SMTP and Handlebars templates stored as `.hbs` files. Unlike WhatsApp templates, email templates are not loaded from MongoDB.

## Send an email notification

Send a `POST /v1/notifications` request with an `Authorization: Bearer <NOTIFICATION_SERVICE_TOKEN>` header and a JSON body:

```json
{
  "tenantId": "665f1a2b3c4d5e6f7890abcd",
  "channel": "email",
  "category": "transactional",
  "recipient": "alex@example.com",
  "templateCode": "reset-password",
  "variables": {
    "customerName": "Alex",
    "resetUrl": "https://example.com/reset?token=example-token",
    "expiresAt": "2026-11-28 18:00"
  },
  "idempotencyKey": "password-reset-user-123-20261128"
}
```

Required fields are the tenant ID, channel, category, recipient, template code, and idempotency key. `variables` must include every variable required by the selected template. `scheduledAt` and `metadata` are optional.

The API validates the request, checks its idempotency key, and saves the notification with `queued` status. Reusing the same key with the same payload returns the existing notification; using it with a different payload returns a conflict.

## Template files

The `templateCode` selects a file under `src/templates/email/`. Codes are converted to lowercase filenames, with underscores converted to hyphens; for example, `RESET_PASSWORD` and `reset-password` both select `reset-password.hbs`.

Each template starts with a subject and comma-separated required-variable header, followed by a blank line and the HTML body:

```text
Subject: Reset your password
Required-Variables: customerName, resetUrl, expiresAt

<h1>Password reset</h1>
<p>Hello {{customerName}}, use this link to reset your password:</p>
<p><a href="{{resetUrl}}">Reset password</a></p>
<p>This link expires at {{expiresAt}}.</p>
```

The existing example templates are:

- `src/templates/email/welcome.hbs`
- `src/templates/email/followup-reminder.hbs`
- `src/templates/email/reset-password.hbs`

The shared wrapper is `src/templates/email/layouts/base.hbs`. Add new template files to `src/templates/email/` and keep the `Subject` and `Required-Variables` headers. The Nest build copies templates to `dist/templates/email/`.

## Delivery

The delivery worker polls queued notifications when `NOTIFICATION_WORKER_ENABLED` and `NOTIFICATION_DELIVERY_ENABLED` are enabled. For an email notification, it:

1. Loads the `.hbs` file and shared layout using the notification's template code.
2. Verifies the required variables are present and renders the subject and HTML with Handlebars.
3. Selects the SMTP provider using `NOTIFICATION_EMAIL_PROVIDER`.
4. Sends the email and records the SMTP message ID.

On success, the notification becomes `accepted`. This means the SMTP server accepted the message; it does not confirm delivery to the recipient's inbox. Failures are recorded and retried with exponential backoff until `NOTIFICATION_MAX_ATTEMPTS` is reached, after which the notification becomes `failed`.

Use `GET /v1/notifications/:id?tenantId=<tenantId>` to check its status. Failed notifications can be queued again with `POST /v1/notifications/:id/retry` and a JSON body containing `tenantId`.

## SMTP configuration

Set these environment variables for the deployment:

| Variable | Purpose |
| --- | --- |
| `NOTIFICATION_EMAIL_PROVIDER` | Set to `smtp` |
| `SMTP_HOST` | SMTP server hostname |
| `SMTP_PORT` | SMTP server port; defaults to `587` |
| `SMTP_SECURE` | Set to `true` for implicit TLS, otherwise `false` (commonly used with STARTTLS on port 587) |
| `SMTP_USER` | Optional SMTP username |
| `SMTP_PASS` | Optional SMTP password; configure together with `SMTP_USER` |
| `SMTP_FROM_EMAIL` | Sender address; falls back to `EMAIL_FROM` |
| `EMAIL_FROM` | Optional fallback sender address |

Keep SMTP credentials and the service token in deployment secrets; do not commit real credentials to the repository.
