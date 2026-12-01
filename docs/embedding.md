# Embedding the editor

Another web app can show the openPlan3D editor inside its own pages, hand it a plan and receive
every save, so its users never download a file to upload it again in the same app. Nothing
changes without `?embed=1`.

## Serving

Build the editor next to the host app, preferably on the same origin:

```sh
NODE_ENV=production OPENPLAN3D_BASE_PATH=/plan PUBLIC_ENABLE_ANALYTICS=false npm run build
HOST=127.0.0.1 PORT=4190 node build
```

`OPENPLAN3D_BASE_PATH` serves the editor under a sub path, so the host can forward `/plan/*` to
it. On the same origin no CORS or extra configuration is needed. A host on another origin is
named at build time: `PUBLIC_EMBED_ALLOWED_ORIGINS=https://home.example,https://other.example`.

## What changes in embed mode

- The editor waits for the host's plan instead of opening the project library or the welcome page.
- Firebase is never loaded, and the iOS capture import from Firebase Storage is not used.
- The back link becomes **Done**, which saves and hands the plan back; a host with its own way back sends `done: false` and the button is left out.
- The host's plan wins over a copy of the same project kept in this browser from an earlier visit; saving it never reports "changed in another tab".
- Opening other projects, other planners, sharing with an assistant and imports are hidden; the
  host app owns its plans. Exports (PNG, SVG, DXF, PDF, JSON) stay.
- The plan is still autosaved in the browser, so nothing is lost if the host does not answer.

## Messages

All messages are plain objects `{ type: 'openplan3d', version: 1, kind, ... }` sent with
`postMessage`. The editor accepts messages only from its parent window and from allowed origins.

| From | `kind` | Fields |
| --- | --- | --- |
| editor | `ready` | none: the editor is listening |
| host | `load` | `project` (an openPlan3D project, as the JSON export writes it) **or** `roomPlan` (a plan in the [handoff format](handoff-format-v1.md)); optional `name`, `language` (`de`, `en`, …), `theme` (`light`, `dark`, `system`), `done: false` (no Done button, for hosts with their own way back), `outlines` (with `roomPlan` only: `[{ label?, points: [[x, y], …] }]` in metres on the plan, such as the boundary of the lot, drawn on the ground floor as dimension lines with the label inside) |
| editor | `changed` | `project`, after every completed autosave |
| editor | `done` | `project`, when the user taps Done |

A minimal host:

```html
<iframe id="plan" src="/plan/editor?embed=1" title="Floor plan"></iframe>
<script>
  const frame = document.getElementById('plan');
  addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
    const m = event.data;
    if (m?.type !== 'openplan3d' || m.version !== 1) return;
    if (m.kind === 'ready') frame.contentWindow.postMessage(
      { type: 'openplan3d', version: 1, kind: 'load', roomPlan: myPlan, language: 'de' }, location.origin);
    if (m.kind === 'changed') keep(m.project);
    if (m.kind === 'done') { keep(m.project); frame.remove(); }
  });
</script>
```

[DomusVox](https://github.com/motom001/domusvox) is the first app to embed the editor this way.
