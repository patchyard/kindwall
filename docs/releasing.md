# Cutting a release

A release is a version tag on `main`. Pushing the tag runs the
[release workflow](../.github/workflows/release.yml), which:

- checks that the tag matches the version in every `package.json` and in `apps/server/src/version.ts`
- publishes a GitHub release with notes and the widget script, `kindwall-embed-<version>.js`, plus
  its SHA-256 checksum, for anyone who'd rather host the script themselves
- builds the Docker image for `linux/amd64` and `linux/arm64` and pushes it to
  `ghcr.io/patchyard/kindwall` as `<version>`, `<major>.<minor>` and `latest`

## Choosing the number

Kindwall follows [semantic versioning](https://semver.org). Before 1.0:

- **patch** (0.1.0 → 0.1.1): fixes only.
- **minor** (0.1.x → 0.2.0): new features, and anything that changes the embed snippet, the API,
  configuration or the database in a way that needs attention when upgrading. Say what to do in
  the changelog.

## Steps

1. **Prepare on `develop`.** From `develop`, make a branch `chore/release-X.Y.Z` and run:

   ```bash
   node tools/set-version.mjs X.Y.Z
   ```

   In [CHANGELOG.md](../CHANGELOG.md), turn **Unreleased** into `## [X.Y.Z] - YYYY-MM-DD`, add a
   fresh empty **Unreleased** above it, and update the comparison links at the bottom. Run
   `pnpm verify`, `pnpm build` and `pnpm e2e`, then open a pull request into `develop`.

2. **Promote to `qa`.** Open a pull request from `develop` into `qa` and merge it with a merge
   commit. On a clean machine, `docker compose up --build`, then send a written and a recorded
   testimonial from a phone, approve them, and embed a wall on a test page.

3. **Promote to `main`.** Open a pull request from `qa` into `main` and merge it with a merge
   commit once CI passes.

4. **Tag.**

   ```bash
   git switch main && git pull
   git tag -a vX.Y.Z -m "Kindwall X.Y.Z"
   git push origin vX.Y.Z
   ```

5. **Finish the release page.** When the workflow is done, replace the generated release notes
   with the changelog section.

6. **Try the published image.** On a test machine, set `KINDWALL_IMAGE=ghcr.io/patchyard/kindwall:X.Y.Z`
   in `.env`, then `docker compose pull app && docker compose up -d`.

7. **Point Render at it.** Update the image tag in [render.yaml](../render.yaml) through a pull
   request into `develop`.

## Fixing a release

For an urgent fix, branch `hotfix/…` from `main`, open the pull request into `main`, release a
patch version from there, then merge `main` back into `qa` and `develop` so nothing is lost.
