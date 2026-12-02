# Reporting a security problem

Kindwall holds what customers write about a business, along with their names, photos, videos and
sometimes email addresses, and its widget runs on other people's websites. If you find a way to
misuse it, please tell us privately first.

**How:** on GitHub, open this repository's **Security** tab and choose **Report a vulnerability**.
Please don't open a public issue or discussion.

Helpful to include:

- what an attacker could do, and what they need first (an account? a workspace? nothing?)
- steps or a small proof of concept
- the version (`/api/health` shows it) or commit, and how Kindwall was deployed

**What happens next:** you'll get a reply within three working days. We'll confirm the problem,
agree on a fix and a disclosure date with you, release the fix, and publish an advisory that
credits you unless you prefer otherwise.

## What we want to hear about

- Getting testimonials, files or private details (authors' email addresses, consent records,
  webhook secrets) without permission: pending or rejected testimonials through public addresses,
  or one workspace reaching another's data
- Running script in someone else's browser through anything Kindwall displays: testimonial text,
  names, links, form wording, wall settings, in the dashboard, on public pages, or on a site that
  embeds a wall
- Signing in as someone else, or acting for them from another site
- Getting past the collection form's checks on uploads or form tokens
- Making a webhook reach private network addresses while `WEBHOOKS_ALLOW_PRIVATE` is off

## What's out of scope

- Problems in your own infrastructure (proxy, database, host, DNS)
- Something only an owner or admin of the same workspace could do to that workspace
- A wall's custom CSS changing how that wall looks; it's written by the workspace and stays inside
  the widget
- Spam that gets past the form's protections (do open a regular issue about it)
- Overloading a server with traffic

## Supported versions

Fixes go into the newest release. Run the latest version; [docs/self-hosting.md](docs/self-hosting.md)
explains how to upgrade.
