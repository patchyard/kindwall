# Self-hosting Kindwall

Kindwall is a single container next to a Postgres database. This guide covers a server with
Docker Compose, HTTPS, file storage, email, backups and upgrades, then a free setup on Render
with Neon.

## What you need

- A machine with Docker and the Compose plugin, 1 CPU and 1 GB of memory or more.
- A domain or subdomain pointing at it, for HTTPS. Browsers only let a page use the camera over
  HTTPS (or on `localhost`), so video testimonials need it.
- Optionally, an SMTP account for notification emails and an S3-compatible bucket for files.

## Start it

```bash
git clone https://github.com/patchyard/kindwall.git
cd kindwall
cp .env.example .env
```

Edit `.env` before the first start:

- `APP_URL=https://kindwall.example.com`, the address people will use.
- `POSTGRES_PASSWORD=` followed by a long random value (`openssl rand -hex 24`). Postgres only
  reads it when it creates the database, so set it now.

Then:

```bash
docker compose up --build -d
docker compose logs -f app   # Ctrl+C to stop following
```

Compose builds the image from `deploy/Dockerfile`, starts Postgres 17, waits for it, and starts
Kindwall, which brings the database schema up to date on every start. Data lives in two Docker
volumes: one for Postgres and one for Kindwall's `/data` (the generated secret, and uploaded
files when they're stored locally).

Open the address, create your account, and if the server is only for your team, set
`ALLOW_SIGNUP=false` and run `docker compose up -d` again.

## Put HTTPS in front

Kindwall listens on port 3000 without TLS. Put a reverse proxy in front of it, set
`TRUST_PROXY=true` in `.env` so it sees visitors' real addresses, and let request bodies be at
least as large as your largest allowed video.

[Caddy](https://caddyserver.com) gets certificates by itself:

```caddyfile
kindwall.example.com {
	request_body {
		max_size 64MB
	}
	reverse_proxy 127.0.0.1:3000
}
```

nginx:

```nginx
server {
    server_name kindwall.example.com;
    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    # plus your TLS settings (for example from certbot)
}
```

## Choose where files go

Set `STORAGE_DRIVER` in `.env`:

- **`local`** (default) keeps files in the `/data` volume. Simple; back the volume up with the
  database.
- **`s3`** uses any S3-compatible service: AWS S3, Cloudflare R2, Backblaze B2, MinIO, Garage.
  Fill in `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`, plus `S3_ENDPOINT` for
  anything that isn't AWS. Kindwall serves every file through itself, so the bucket stays private.
- **`postgres`** stores files in the database. Use it only where the disk doesn't survive a
  restart, and keep videos small (`MAX_VIDEO_BYTES=15728640` or less).

Switching drivers later doesn't move files that are already stored.

## Send email

Set `SMTP_URL` and `SMTP_FROM`. Any provider that offers SMTP works. Each person chooses in their
own settings whether to get an email for new testimonials, and each space can opt out.

## Back up

Two things hold all your data: the Postgres database and, with local storage, the `/data` volume.
A nightly job such as this keeps both (adjust the volume name to `docker volume ls`):

```bash
stamp=$(date +%F)
docker compose exec -T db pg_dump -U kindwall --format=custom kindwall > "kindwall-db-$stamp.dump"
docker run --rm -v kindwall_app-data:/data:ro -v "$PWD":/out alpine \
  tar -czf "/out/kindwall-files-$stamp.tar.gz" -C /data .
```

To restore, stop the app (`docker compose stop app`), load the dump with
`pg_restore --clean --if-exists`, unpack the files into the volume, and start it again. Workspace
owners and admins can also download every testimonial as JSON or CSV from the dashboard's
settings.

## Upgrade

Read the [changelog](../CHANGELOG.md), take a backup, then:

```bash
git pull
docker compose up --build -d
```

Schema changes are applied when the new version starts.

To run a published image instead of building, set `KINDWALL_IMAGE=ghcr.io/patchyard/kindwall:<version>`
in `.env` and run `docker compose pull app && docker compose up -d`. Images are published from
the first tagged release.

## Free hosting on Render and Neon

Render's free web service can run the published image, with a free Neon Postgres database. The
free service's disk is erased on every restart, so files go into the database, and it sleeps
after a quiet spell: the first visitor afterwards waits up to a minute. Fine for trying Kindwall
or a low-traffic site; use a paid plan or another host if a slow first load would hurt.

1. Create a Neon project and copy its connection string (keep `?sslmode=require`).
2. In Render, choose **New → Blueprint**, connect this repository or your fork, and let it read
   [render.yaml](../render.yaml).
3. Paste the Neon connection string when asked for `DATABASE_URL`. Render generates `APP_SECRET`,
   and Kindwall uses the service's `onrender.com` address unless you set `APP_URL`.
4. Open the service, create your account, then set `ALLOW_SIGNUP=false` in the service's
   environment if it's just for you.

## Before you announce it

- `APP_URL` is the HTTPS address, and the proxy forwards `X-Forwarded-*` with `TRUST_PROXY=true`.
- `ALLOW_SIGNUP=false`, unless you mean to host other people.
- `SEED_DEMO_DATA` is off.
- `POSTGRES_PASSWORD` isn't the default, and Postgres isn't reachable from the internet (Compose
  binds it to `127.0.0.1`).
- Backups run, and you've restored one once to be sure they work.
- `WEBHOOKS_ALLOW_PRIVATE` is off if strangers can create workspaces.
