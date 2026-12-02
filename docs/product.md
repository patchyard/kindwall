# Kindwall: what it is and how it behaves

Kindwall collects testimonials from your customers and shows the ones you approve on your website.
It is open source (Apache-2.0) and self-hosted: one container and a Postgres database.

## Who it's for

Small software companies, agencies, course creators and freelancers who pay a monthly fee for a
hosted testimonial service, mostly to get three things: a link to send to happy customers, a place
to approve what comes back, and a widget for their site. Kindwall gives them those three things on
a server they control.

## The four nouns

- **Workspace.** A team's account. It owns everything below. People belong to one or more
  workspaces as an owner, admin or member.
- **Space.** One product, service or event you collect for. Each space has a public collection
  page at `/c/<slug>` and its own form settings, review rule, notifications and webhook.
- **Testimonial.** What someone sent (text, video, or both, with a rating, photo and details about
  the author), or a quote you imported from elsewhere. It is _pending_, _approved_ or _rejected_.
- **Wall.** A chosen, styled selection of one space's approved testimonials. Each wall has a
  hosted page at `/w/<slug>` and an embed snippet.

## How it works

1. **Make a space.** Name it, add your logo and brand colour, write a headline, a short message
   and up to three prompt questions. Choose whether people write, record a video, or pick either.
   Rating, photo, job title and company, email and website are each hidden, optional or required.
   Every label, hint and button on the form can be reworded, which is also how you translate it.
2. **Share the link.** People fill in the form on any device. Videos are recorded in the browser
   with a countdown and a chance to re-record, or uploaded. Before sending they agree to your
   consent text, which says plainly how the testimonial will be used. Afterwards they see your
   thank-you message and, if you set one, are sent on to a page of yours.
3. **Review.** New testimonials wait in the inbox as pending. Approve, reject, feature, tag,
   correct a typo (the change is marked as an edit), or act on many at once. A space can approve
   5-star, or 4-star and up, or everything, automatically. Members can get an email for each new
   one, and the space can call a webhook.
4. **Show.** A wall picks testimonials by tag, minimum rating, featured, text or video, and source,
   sorts them, and caps how many appear. It sets the layout (grid, masonry, carousel, list or
   spotlight), theme, columns, font, accent colour, corners, shadow, text length, autoplay, what
   each card shows, a link inviting more testimonials, and optional custom CSS. The editor
   previews every change on a light or dark page at desktop or phone width.

   ```html
   <div data-kindwall="homepage"></div>
   <script src="https://kindwall.example.com/embed.js" async></script>
   ```

5. **Import.** Paste in testimonials you already have, with where they came from (X, LinkedIn,
   Google, G2, Capterra, Product Hunt, Trustpilot, email or other), a link, a date and a photo.
   Imported testimonials are approved straight away.

## Data and privacy

- Consent is required on the collection form, and the exact wording agreed to is stored with the
  time.
- Authors' email addresses are optional, visible only to the workspace, and never published.
- Public endpoints and the widget only ever see approved testimonials. Photos and videos of
  anything else are only served to signed-in members of the workspace.
- Deleting a testimonial deletes its files. Deleting a space deletes its testimonials and walls.
- Owners and admins can export every testimonial as JSON or CSV at any time.
- The widget and the public pages make no requests to anyone but your Kindwall server, set no
  cookies, and do no tracking.

## Keeping spam out

The collection form has a hidden field that only bots fill in, refuses submissions sent faster
than a person could type, and limits how many each address can send per hour. Uploads are checked
by their contents (PNG, JPEG or WebP images; WebM or MP4 video) and against size limits. Unless a
space's auto-approve rule says otherwise, nothing appears on a wall until someone approves it.

## How it's built

One Node 22 process (Fastify) serves the API, the dashboard, the public pages and the widget.
Data lives in Postgres through Drizzle. Files go to local disk, any S3-compatible store, or
Postgres itself on hosts without a lasting disk.

| Path                | What's there                                                                            |
| ------------------- | --------------------------------------------------------------------------------------- |
| `apps/server`       | The server: accounts, workspaces, spaces, testimonials, walls, files, mail and webhooks |
| `apps/dashboard`    | The React app: dashboard, collection pages and hosted wall pages                        |
| `packages/widget`   | `embed.js`: plain TypeScript, no dependencies                                           |
| `packages/shared`   | Types, validation and rules used by server, dashboard and widget                        |
| `packages/database` | Database schema and SQL migrations                                                      |
| `packages/config`   | Reads and checks the environment                                                        |
| `tests/e2e`         | Browser tests of the whole journey, from sign-up to an embedded wall                    |
| `deploy`            | The Docker image                                                                        |

## Not in 0.1

- Inviting people by email (today an owner or admin adds someone who already has an account)
- QR codes for collection links
- Pulling reviews automatically from X, LinkedIn or Google
- Retrying failed webhooks
- Transcripts and captions for videos
- A custom domain per space
- Comparing two wall designs
- A WordPress plugin
