# Changelog

Notable changes to Kindwall, newest first. Versions follow [semantic versioning](https://semver.org);
[docs/releasing.md](docs/releasing.md) explains how a release is made.

## [Unreleased]

## [0.1.0] - 2026-12-02

First release.

### Collection pages

- A public page per space at `/c/<slug>`, with your logo, brand colour, headline, message and up
  to three prompt questions.
- Written testimonials, videos, or a choice of both. Videos can be recorded in the browser, with a
  countdown and re-recording, or uploaded; each space sets the maximum length.
- Rating, photo, job title and company, email and website: each one hidden, optional or required.
- Every label and button on the form can be reworded, so the form can be translated.
- Your own consent wording, stored with each testimonial along with when it was given.
- A thank-you message, an optional redirect afterwards, and a switch to stop accepting new
  testimonials.
- Spam protection: a honeypot field, a minimum time on the page, a per-address hourly limit, and
  upload checks by file contents.

### Reviewing

- An inbox with pending, approved and rejected views, search, a filter by space, and bulk approve,
  reject and delete.
- Featuring, tags, and corrections to the wording, which are marked as edits.
- Automatic approval per space: never, 5-star only, 4 stars and up, or everything.
- Importing testimonials from X, LinkedIn, Google, G2, Capterra, Product Hunt, Trustpilot, email
  or elsewhere, with the original link and date.

### Walls

- Grid, masonry, carousel, list and spotlight layouts; light, dark or automatic theme; columns,
  font, accent colour, corner radius, shadow, text length and autoplay.
- Filters by tag, minimum rating, featured, text, video and imported; five sort orders; a limit
  on how many appear.
- Per-card choices (photo, role, link, rating, date, source), an "add yours" link, the option to
  hide the Kindwall credit, and custom CSS.
- A live preview on a light or dark page, at desktop or phone width.
- A hosted page per wall at `/w/<slug>`, and an embed script of about 15 KB that draws inside a
  shadow root and works under a strict Content-Security-Policy.

### Teams and data

- Workspaces with owner, admin and member roles; people with an account can be added by email.
- An activity log of who changed what.
- Email notifications over SMTP, chosen per person and per space.
- Signed webhooks for new and approved testimonials, with a test button and secret rotation.
- Export of every testimonial as JSON or CSV.

### Running it

- One Docker image plus Postgres, with a Compose file and a Render blueprint.
- Files on local disk, in any S3-compatible bucket, or in Postgres.
- Every setting checked at startup; see [docs/configuration.md](docs/configuration.md).

[Unreleased]: https://github.com/patchyard/kindwall/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/patchyard/kindwall/releases/tag/v0.1.0
