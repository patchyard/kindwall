# Contributing

Kindwall is maintained by one person under the Patchyard name, and help is welcome: bug reports,
fixes, documentation, translations of the collection form's default text, and features from the
roadmap in [docs/product.md](docs/product.md).

## Before you write code

- **Small fixes** (a bug, a typo, a missing test): open a pull request directly.
- **Anything bigger** (a new feature, a new setting, a change to the database, the API or the
  embed snippet): open an issue first and describe what you have in mind. A short conversation
  about the approach saves you from rewriting it later.
- Comment on an issue before starting on it, so two people don't do the same work.

## Getting set up

[docs/development.md](docs/development.md) has the details. The short version:

```bash
corepack enable && pnpm install
cp .env.example .env
docker compose up -d db
docker compose exec db createdb -U kindwall kindwall_test
pnpm db:migrate
pnpm dev
```

## What a good pull request looks like

- **It does one thing.** Separate refactors from behaviour changes.
- **It comes with tests.** New behaviour gets a test, and so does the case that must be refused:
  someone from another workspace, a testimonial that isn't approved, a file that isn't what it
  claims to be.
- **It keeps public data public and private data private.** Collection pages, wall pages, the
  widget and `/api/public/*` may only expose approved testimonials and never an author's email or
  consent details. If your change touches these, say how you checked.
- **It keeps the widget lean.** `packages/widget` runs on other people's websites. No
  dependencies, no `innerHTML` with anything a customer wrote, no links other than http(s), and
  nothing a strict Content-Security-Policy would block.
- **It updates the docs** when it changes configuration, the API, webhooks or how to run Kindwall,
  and adds a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) when users will notice.
- **It passes the checks:** `pnpm verify`, and `pnpm build && pnpm e2e` when you changed the
  dashboard, the collection page or the widget. CI runs the same.

Database changes go in `packages/database/src/schema.ts`, with a migration from
`pnpm db:generate`. Never edit a migration that has already been released.

## Branches

`main` is what's released, `qa` is the next release being tested, and `develop` collects finished
work. All three are protected: changes only arrive through pull requests that pass CI, and the
maintainer merges.

- Branch from `develop` and name the branch after the change: `feature/wall-pagination`,
  `fix/carousel-keyboard`, `docs/caddy-example`, `chore/update-fastify`. Pull requests from forks
  can use any name.
- Open your pull request against `develop`. It's squashed when merged.
- `develop` → `qa` → `main` promotions and `hotfix/*` branches are the maintainer's job; see
  [docs/releasing.md](docs/releasing.md).

A check on every pull request rejects branches aimed at the wrong target.

## Words on screen

Kindwall's audience isn't technical, and the people filling in a collection page owe us nothing.
Write interface text that way:

- Sentence case, plain words, no jargon. "Approve", not "Moderate"; "Collection page", not
  "Submission endpoint".
- Buttons name their action ("Create wall"), and the confirmation uses the same verb ("Wall
  created").
- Errors say what happened and what to do about it, without apologising.

## Commit messages

Start with a verb in the imperative and say what changes for the person using Kindwall:
`Pause carousel autoplay while a card has focus`. Add a body when the reason isn't obvious.

## Using AI tools

You're welcome to. You remain the author: you've read and understood every line, run the tests,
and can answer questions about it in review. Mention it in the pull request if a tool wrote a
substantial part.

## Response times

Issues and pull requests usually get a first reply within a week. If you've heard nothing after
two weeks, a friendly ping is welcome.

## License

Contributions are accepted under the [Apache License 2.0](LICENSE), the same license as the rest of
the project.
