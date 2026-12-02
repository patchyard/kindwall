# Kindwall

[![CI](https://github.com/patchyard/kindwall/actions/workflows/ci.yml/badge.svg)](https://github.com/patchyard/kindwall/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Kindwall gathers testimonials from the people who use your product and puts the best ones on your
website. You run it yourself: one container, one Postgres database, no monthly fee, and every word
your customers write stays in a database you own.

It covers the same ground as hosted tools such as Senja and Testimonial.to:

| You want to…                    | In Kindwall                                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Ask customers for a testimonial | Send them a **collection page** (`/c/your-product`). They write, rate, add a photo, or record a short video right in the browser.               |
| Decide what gets published      | Everything waits in the **inbox** until someone approves it. Feature, tag, fix typos, or approve in bulk.                                       |
| Show testimonials on your site  | Build a **wall**: pick the testimonials and the look, preview it live, then paste two lines of HTML or link to its hosted page (`/w/homepage`). |
| Hear about new ones             | Email notifications and signed **webhooks** for Slack, Zapier, n8n or your own code.                                                            |
| Bring in what you already have  | **Import** quotes from X, LinkedIn, Google, G2, Capterra, Product Hunt, Trustpilot or an email, with a link back to the original.               |

## Highlights

- **Shape the form to fit.** Text, video, or both. Rating, photo, job title, email and website can
  each be hidden, optional or required, and every piece of text on the form can be reworded,
  which is also how you translate it. Your logo, colour, headline, prompt questions, consent
  wording, thank-you message and redirect.
- **Walls that look like your site.** Grid, masonry, carousel, list or spotlight; light, dark or
  following the visitor's setting; accent colour, font, corners, shadows, what each card shows,
  filters by tag, rating, format and source, sort order, and custom CSS.
- **A small, polite widget.** `embed.js` is about 15 KB with no dependencies. It draws inside a
  shadow root, so your styles and its styles never collide, and it works on pages with a strict
  Content-Security-Policy.
- **Consent you can show.** The exact consent text and the time it was given are stored with each
  testimonial. Authors' email addresses are never published.
- **Spam stays out.** A hidden honeypot, a minimum time on the form, per-address limits, and file
  checks by content rather than by name. Nothing goes public without approval unless you set an
  auto-approve rule.
- **Teams.** Workspaces with owners, admins and members, an activity log, and JSON or CSV export.

## Try it

You need Docker.

```bash
git clone https://github.com/patchyard/kindwall.git
cd kindwall
cp .env.example .env
docker compose up --build
```

Open <http://localhost:3000> and create an account. Then:

1. Go to **Spaces**, create one for your product, and copy its collection link.
2. Open the link (or send it to a happy customer) and send a testimonial.
3. Approve it in the **Inbox**.
4. Go to **Walls**, create a wall, adjust it with the live preview, and copy the embed code:

   ```html
   <div data-kindwall="homepage"></div>
   <script src="http://localhost:3000/embed.js" async></script>
   ```

Prefer to look around first? Add `SEED_DEMO_DATA=true` to `.env` before starting and sign in as
`demo@kindwall.dev` with the password `kindwall-demo-password`. Leave it off on a server other
people can reach.

## Running it for real

Kindwall needs to know its public address (`APP_URL`), because collection links, the embed
snippet and video URLs are built from it. [docs/self-hosting.md](docs/self-hosting.md) walks
through HTTPS behind a reverse proxy, where files are stored, email, backups, upgrades, and a free
setup on Render with a Neon database. Every setting is listed in
[docs/configuration.md](docs/configuration.md).

## Documentation

| Read                                           | For                                                    |
| ---------------------------------------------- | ------------------------------------------------------ |
| [docs/product.md](docs/product.md)             | What Kindwall does, how it treats data, what's planned |
| [docs/self-hosting.md](docs/self-hosting.md)   | Deploying, storage, email, backups, upgrades           |
| [docs/configuration.md](docs/configuration.md) | Every environment variable                             |
| [docs/webhooks.md](docs/webhooks.md)           | Events, payloads and checking signatures               |
| [docs/api.md](docs/api.md)                     | The HTTP API the dashboard uses, for scripting         |
| [docs/development.md](docs/development.md)     | Working on Kindwall itself                             |

## Status

Version 0.1.0. Kindwall is young and maintained by one person under the Patchyard name. The
server, dashboard and widget are covered by unit, integration and browser tests that run on every
change. Published Docker images start with the first tagged release; until then, build locally as
shown above.

Found a bug or have an idea? [Open an issue](https://github.com/patchyard/kindwall/issues/new/choose).
Want to help? Start with [CONTRIBUTING.md](CONTRIBUTING.md). Security problems go through
[SECURITY.md](SECURITY.md), not public issues.

## License

Apache License 2.0. See [LICENSE](LICENSE).
