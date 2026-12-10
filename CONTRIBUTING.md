# Contributing

## About this fork

This is the DomusVox fork of [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D).
`main` mirrors upstream; our work lives on `embed-mode`, which DomusVox pins by commit.

Every change to this fork starts with an issue here:

1. Open an issue first, in the persona format ("As <persona> I want ..., so that I ...")
   with a short title, and tag it with a persona, `type:*`, `size:*` (bugs also
   `severity:*`) and a milestone.
2. Label it **`upstream`** when it is a general bug fix or improvement that
   laanlabs could take as is, or **`domusvox`** when only the DomusVox embedding needs it.
3. Work on a branch named after the issue, `issue-<n>-<short-topic>` (for example
   `issue-206-plan-and-3d`; several issues `issue-205-206-<topic>`), and open a pull
   request against `embed-mode` that names the issue ("Closes #<n>"). No direct
   commits on `embed-mode`. The branch is deleted after the merge.
4. Keep `upstream` changes free of DomusVox specifics, so the same commits can later
   go to laanlabs as an issue plus a linked pull request. Nothing is offered upstream
   until the maintainer of this fork decides so.
5. After an `upstream` change is merged into `embed-mode`, bring the same change to
   the branch **`upstream-preview`** (a pull request against it, usually a
   `git cherry-pick -x` without embed-only files). That branch starts from upstream
   `main` and carries only `upstream` changes, one commit per change, so laanlabs
   can pick them one by one. Merge its pull requests with "Rebase and merge".
6. Every push to `upstream-preview` runs
   [pages-preview.yml](.github/workflows/pages-preview.yml) there: type check, unit
   tests, a static build (`OPENPLAN3D_STATIC=1`, no server) and deployment to
   <https://motom001.github.io/openPlan3D/>, where anyone can try the changes.
   Server-only features (assistant shares, iPhone handoffs, MCP) are not part of
   that preview.

Start with the [capability reference](FEATURES.md) and [current backlog](NEXT.md).
This repository contains the web editor; native companion development and release
requirements are tracked separately in NEXT.

## Local setup

Use Node.js 24, as specified in [.nvmrc](.nvmrc), and npm:

```sh
npm ci
npm run dev
```

The local editor does not require Firebase credentials or an account. Keep secrets,
private scans and generated build/test artifacts out of commits. Prefer synthetic
plans and images when reporting or testing a problem; remove personal information
from screenshots and logs before sharing them.

## Reproduce and fix a problem

Describe the trigger, expected result and observed result. Include the commit or
release, browser/OS, viewport and input method when relevant. Reduce the problem
to a small importable JSON/package fixture or a short sequence from a new project.
The [bug template](.github/ISSUE_TEMPLATE/bug_report.md) provides this structure.

For geometry and data behavior, start with helpers such as
[roomProject](tests/fixtures/project.ts) and the existing tests in `tests/`.
For editor interactions, add a focused Playwright regression in `tests/browser/`
that imports the fixture and checks the user-visible result. Cover save/reload,
Undo/Redo or exported values when those are part of the reported failure. A test
should distinguish the intended behavior from the defect, not just repeat the
implementation. Include the fixture's origin and permission to redistribute it
when it is not synthetic.

For package changes, read the [v1 contract](docs/project-package-v1.md). Preserve
unsupported fields and attachments through round trips unless the format explicitly
requires otherwise. For performance changes, record the workload, hardware,
measurement method and before/after result; a phone viewport is not a physical
phone benchmark.

## Validation

Run focused tests while developing, for example:

```sh
npm test -- tests/rooms.test.ts
npm run check
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run test:browser -- tests/browser/selection-clipboard.spec.ts --project=chromium
```

Playwright uses the production `build/` and starts three servers of its own. Almost every
spec uses the one on port 4188, with analytics and cloud uploads disabled. The one
on port 4189 has production's settings (sharing on, against a bucket that does not
exist; analytics not turned off) and is used only by
`tests/browser/server-environment.spec.ts`, which refuses requests to other hosts.
The one on port 4191 has embed mode on and is used only by
`tests/browser/embed-mode.spec.ts`, which also starts two small host pages on
ports 4198 and 4199.
Rebuild after code changes before browser tests, and keep these ports free. Engine
names are `chromium`, `firefox` and `webkit`. See
[playwright.config.ts](playwright.config.ts) for current settings.

SvelteKit's generated types live in `node_modules/$app`. `npm install <package>`,
`npm uninstall` and `npm prune` delete that folder. `npm run check`, `npm test`,
`npm run dev` and `npm run build` recreate it; before anything else that reads
`tsconfig.json` (an editor, `npx vitest run <file>`), run `npx svelte-kit sync`.

Before review, report the checks appropriate to the change and any failures,
skips or untested environments. Documentation-only changes normally need link
and diff checks rather than a repeated application suite. CI runs the broader
unit/type/build, browser and benchmark checks in
[ci.yml](.github/workflows/ci.yml); do not treat a focused local pass as that full
result. Linux WebKit coverage does not replace Safari or physical iPhone/iPad QA.

## Pull requests

Explain the concrete problem and resulting behavior. Include a small before/after
example or fixture, the validation results, and any compatibility or data
preservation implications. Use the [PR template](.github/pull_request_template.md).
Keep unrelated refactors out of the change. Update the capability reference or
backlog when behavior or remaining work changes; do not label a feature shipped
solely because a local test passed.

Maintainers should use the [release checklist](docs/release-checklist.md) for
release evidence and the existing deployment/cost gates.
