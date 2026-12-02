<!-- Pull requests go into `develop` (see CONTRIBUTING.md → Branches). -->

### What changes

<!-- In a sentence or two, from the point of view of someone using Kindwall. Link the issue: Closes #… -->

### Why

### How you checked it

<!-- Tests you added or ran, browsers or devices you tried, screenshots for anything visible. -->

### Before review

- [ ] Targets `develop`
- [ ] `pnpm verify` passes; `pnpm build && pnpm e2e` too if the dashboard, collection page or widget changed
- [ ] Tests cover the new behaviour and what must be refused
- [ ] Public pages, the widget and `/api/public/*` still expose only approved testimonials, and no emails or consent records
- [ ] Docs and the **Unreleased** section of CHANGELOG.md are updated where people will notice
- [ ] Schema changes come with a migration from `pnpm db:generate`
