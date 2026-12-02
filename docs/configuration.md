# Configuration

Kindwall is configured with environment variables. With Docker Compose, put them in `.env` (start
from `.env.example`). The server checks every variable before doing anything else; if any is
wrong, it exits and lists all the problems at once. An empty value (`KEY=`) counts as not set.

Per-space and per-wall choices (form fields, wording, review rules, notifications, webhooks,
layouts, custom CSS) live in the dashboard, not here.

## The two you must set

**`APP_URL`** — the address people use to reach Kindwall, such as `https://kindwall.example.com`.
Collection links, wall links, the embed snippet, and photo and video addresses are all built from
it, so set it before sharing anything. On Render, it falls back to `RENDER_EXTERNAL_URL` when
unset.

**`DATABASE_URL`** — a Postgres connection string, `postgres://user:password@host:5432/kindwall`.
Kindwall is tested with Postgres 17.

## Server

| Variable           | Default   | Meaning                                                                                                                                         |
| ------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`             | `3000`    | Port to listen on.                                                                                                                              |
| `HOST`             | `0.0.0.0` | Interface to listen on.                                                                                                                         |
| `LOG_LEVEL`        | `info`    | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`.                                                                                 |
| `TRUST_PROXY`      | `false`   | `true` when a reverse proxy in front sets `X-Forwarded-For` and `X-Forwarded-Proto`. Rate limits then apply to the real visitor.                |
| `ALLOW_SIGNUP`     | `true`    | Whether anyone who finds the server can create an account. Turn off once your team is in.                                                       |
| `MIGRATE_ON_START` | `false`   | Bring the database schema up to date when the server starts. The Docker image turns it on.                                                      |
| `SEED_DEMO_DATA`   | `false`   | Create a demo account (`demo@kindwall.dev` / `kindwall-demo-password`) with a space, testimonials and a wall. For trying Kindwall locally only. |
| `RATE_LIMIT_MAX`   | `300`     | Requests per minute from one address, across the API. Sign-up and sign-in attempts get a thirtieth of it (10 by default).                       |

Booleans accept `true`/`false`, `1`/`0` and `yes`/`no`.

## Secret

| Variable                | Default  | Meaning                                                                                                                                    |
| ----------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `APP_SECRET`            | none     | Signs the token each collection form carries. At least 32 characters: `openssl rand -base64 48`.                                           |
| `AUTO_GENERATE_SECRETS` | `true`   | With no `APP_SECRET`, create one on first start and keep it in the file `DATA_DIR/secret`. Set to `false` to insist on an explicit secret. |
| `DATA_DIR`              | `./data` | Holds the generated secret and, with local storage, uploaded files. Mount it as a volume.                                                  |

Changing the secret only affects forms that are open in someone's browser at that moment; they
are asked to reload. Each space has its own webhook signing secret, stored in the database and
replaceable from the space's settings.

## Files

Photos, logos and videos.

| Variable               | Default            | Meaning                                                                                                        |
| ---------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------- |
| `STORAGE_DRIVER`       | `local`            | `local` (a folder), `s3` (any S3-compatible service) or `postgres` (inside the database).                      |
| `STORAGE_LOCAL_DIR`    | inside `DATA_DIR`  | Folder for `local`.                                                                                            |
| `S3_BUCKET`            |                    | Bucket name. Required for `s3`.                                                                                |
| `S3_ACCESS_KEY_ID`     |                    | Required for `s3`.                                                                                             |
| `S3_SECRET_ACCESS_KEY` |                    | Required for `s3`.                                                                                             |
| `S3_ENDPOINT`          |                    | For services other than AWS: Cloudflare R2, Backblaze B2, MinIO, Garage, SeaweedFS.                            |
| `S3_REGION`            | `us-east-1`        |                                                                                                                |
| `S3_FORCE_PATH_STYLE`  | `true`             | Most self-hosted services need path-style addresses. Use `false` for AWS buckets with virtual-host addressing. |
| `MAX_IMAGE_BYTES`      | `3145728` (3 MB)   | Largest photo or logo. Between 16 KB and 20 MB.                                                                |
| `MAX_VIDEO_BYTES`      | `41943040` (40 MB) | Largest video. `0` switches video testimonials off everywhere.                                                 |

Kindwall always serves files itself, so buckets can stay private. Files belonging to testimonials
that aren't approved are only served to signed-in members of the workspace. Videos are served in
ranges, so they start playing before they finish downloading.

`postgres` storage is meant for small servers on hosts that wipe their disk on restart. Videos
make the database grow quickly, so keep `MAX_VIDEO_BYTES` at 15 MB or less, or `0`.

## Built assets

You only need these when running the server from somewhere other than this repository's layout.
The Docker image sets all three.

| Variable         | Default                        | Meaning                       |
| ---------------- | ------------------------------ | ----------------------------- |
| `DASHBOARD_DIR`  | `apps/dashboard/dist`          | The built dashboard.          |
| `WIDGET_DIR`     | `packages/widget/dist`         | Folder containing `embed.js`. |
| `MIGRATIONS_DIR` | `packages/database/migrations` | SQL migrations.               |

## Protecting collection pages

| Variable               | Default | Meaning                                                                                        |
| ---------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| `MIN_FORM_SECONDS`     | `4`     | A testimonial sent sooner than this after the page loaded is refused. `0` turns the check off. |
| `SUBMISSIONS_PER_HOUR` | `20`    | Testimonials one address may send per hour.                                                    |

## Email

| Variable    | Meaning                                                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `SMTP_URL`  | Your mail server, `smtp://` or `smtps://`, e.g. `smtps://user:password@smtp.example.com:465`. Leave empty and Kindwall sends no email. |
| `SMTP_FROM` | The sender, e.g. `Kindwall <kindwall@example.com>`. Required with `SMTP_URL`.                                                          |

When email is on, a new testimonial in a space with notifications enabled is emailed to every
member of the workspace who has turned on notifications for themselves. Each person gets a
separate message.

## Webhooks

| Variable                 | Default | Meaning                                                                                                                                                                      |
| ------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WEBHOOKS_ALLOW_PRIVATE` | `false` | Allow webhooks to reach private and local network addresses. Only for servers where everyone who can create a workspace is trusted, e.g. posting to n8n on your own network. |

See [webhooks.md](webhooks.md) for what is sent.
