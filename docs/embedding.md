# Embedding the editor

Another web app can show the openPlan3D editor inside its own pages, hand it a plan and receive
every save, so its users never download a file to upload it again in the same app. Nothing
changes without `?embed=1`.

The base is laanlabs' **Embed v1**, described in [embedding-v1.md](embedding-v1.md): who may embed,
`ready`, `load`, `loaded`, `changed`, `done`, `error`, storage and identity. This page describes
what this fork adds on top of it (#311); everything here is optional for a host that speaks v1
only.

## Serving

Build the editor next to the host app, preferably on the same origin:

```sh
NODE_ENV=production OPENPLAN3D_BASE_PATH=/plan PUBLIC_ENABLE_ANALYTICS=false npm run build
PUBLIC_EMBED_ALLOWED_ORIGINS=self HOST=127.0.0.1 PORT=4190 node build
```

`OPENPLAN3D_BASE_PATH` serves the editor under a sub path, so the host can forward `/plan/*` to
it. `PUBLIC_EMBED_ALLOWED_ORIGINS` is read when the server starts and is required: without it
embed mode is off. `self` is the origin the editor is served from, which is the host's own origin
when it forwards `/plan/*`; a host on another origin is named instead:
`PUBLIC_EMBED_ALLOWED_ORIGINS=https://home.example,https://other.example`.

## What changes in embed mode

- The editor waits for the host's plan instead of opening the project library or the welcome page.
- Firebase is never loaded, and the iOS capture import from Firebase Storage is not used.
- The back link becomes **Done**, which saves and hands the plan back; a host with its own way back sends `done: false` and the button is left out.
- The host's plan wins over a copy of the same project kept in this browser from an earlier visit; saving it never reports "changed in another tab".
- Opening other projects, other planners, sharing with an assistant and imports are hidden; the
  host app owns its plans. Exports (PNG, SVG, DXF, PDF, JSON) stay.
- The plan is still autosaved in the browser, so nothing is lost if the host does not answer.
- Changing floors keeps the plan's pan and zoom and the 3D viewpoint (**Keep the view when changing floors** is on unless the person turned it off), and the 3D view of an upper floor shows the floors below it.

With `view=1` (fork) the 3D view shows the plan as an architect's model: the walls in front are cut to 120 cm and
change sides as the camera turns, the ground is one calm colour, and lamps the host reports on (`x-domusvox-states`)
light their rooms, above all at night. A still view keeps refining its light for a moment, except at graphics quality
**Low**. Only the picture changes; taps, markers and overlays work as before.
In a dark page the stage is dark as well.

## Messages

All messages are plain objects `{ type: 'openplan3d', version: 1, kind, ... }` sent with
`postMessage`. The editor accepts messages only from its parent window and from allowed origins.
The table lists the v1 messages in short, with the fields this fork adds; [embedding-v1.md](embedding-v1.md)
has the rules of v1 (sizes, error codes, revisions, storage).

**The fork's names.** v1 leaves names that start with `x-` to hosts and forks ([Extensions](embedding-v1.md#extensions)),
so every kind and field this fork adds starts with `x-domusvox-`: the kind `x-domusvox-states`, the `load` field
`x-domusvox-look`, `x-domusvox-rooms` and `x-domusvox-furniture` in `changed` and `done`, `x-domusvox-project` in
`loaded`. The table gives the kinds in full; inside the cells the fork's fields are written without the prefix, and
the fields inside a fork kind (such as `openings` in `x-domusvox-states`) have none. The editor sends only the
prefixed names. It still reads the plain names earlier hosts sent (`states`, `look`, …); where a message has both,
the prefixed one wins. An editor that knows v1 only ignores all of them, as v1 promises.

Hosts of earlier versions of this fork sent `roomPlan`, `language`, `theme` and `wallMeasure` at the top of
`load`, and the editor answered a plan it could not open with `refused`. It still reads the old
spelling (`roomPlan` as `plan`, the other three as `settings`) and answers with `error` now.

| From | `kind` | Fields |
| --- | --- | --- |
| editor | `ready` | none: the editor is listening |
| host | `load` | `project` (an openPlan3D project, as the JSON export writes it; it may hold a whole plot, see [The whole plot](#the-whole-plot)) **or** `plan` (a plan in the [handoff format](handoff-format-v1.md)); v1: `id` (letters, digits, `.`, `-` and `_`: the plan is kept under this id, so the same id each time keeps its version history across visits), `name` (the host owns it: the editor shows it but offers no name or description field), `settings` (`{ language, theme, wallMeasure }`: `language` `de`, `en`, …; `theme` `light`, `dark`, `system`; `wallMeasure` `edge`, walls, doors and windows measured face to face, as inside a room, or `centerline`, axis to axis), `done: false` (no Done button, for hosts with their own way back), `requestId`; pictures inside the plan (tracing images, own symbols) only as `data:image/…`. Fork: `look` (the host's colours, so the editor looks like part of it: `{ accent, accentSoft, ink, muted, line, surface }`, each `#rgb`, `#rrggbb` or `#rrggbbaa`; the accent replaces the editor's blue, the top bar becomes light, and a host that names the plan shows the name in its own bar only; #208), `start` (`templates`: once the plan is loaded, offer the floor plan templates; one fills the active floor, keeping its id, name and level, as one Undo step, and **Start empty** just closes them; a floor with nothing but locked walls keeps them as its outline: only templates that fit into that rectangle are offered, turned or stretched a little and without furniture; #213), `address` (`informal`: German says "du" instead of "Sie"; the standalone app keeps "Sie"; #225), `words` (the host's own terms over the editor's, `{ key: text }` with keys from `src/lib/i18n/locales/en.ts` in the host's `settings.language`, such as `{ "buildTools.objects": "Einrichtung" }`; unknown keys and empty texts are left out; #225), `ai: true` (offer AI images in the settings and the 3D camera panel; they send views of the plan to an outside provider, so an embedded editor hides them unless the host allows them), `outlines` (with `plan` only: `[{ label?, points: [[x, y], …] }]` in metres on the plan, such as the boundary of the lot, drawn on the ground floor as dimension lines with the label inside), `north` (with `plan` only: where north is in degrees clockwise from up, for a plan the host laid straight; drawn as an arrow marked N), `catalog` and `catalogTitle` (see below), `connections` (connections a service line can carry: `[{ id, label, kind }]`, `kind` one of the service line kinds, at most 2000; the line's properties offer those of its kind under **Connects** and keep the chosen id in `ServiceLine.connection`; never saved with the plan; #236), `topics` (the topics the host's person switched on, DomusVox #502: `[{ id, name, lineKinds, catalogCategories, barControls }]` with `id` in `[a-z0-9-]`, `name` in the host's language, `lineKinds` from the service line kinds, `catalogCategories` as heading ids of the Objects panel; with topics the bar shows a **Topic** menu with "Everything" and one tick row per topic: choosing one switches its service line layers on and the others off, draws other furniture faint, opens the Objects panel at its first heading and starts the line tool with its first kind; "Everything" brings the layers back; the choice is kept on the device; without topics nothing changes; a topic with the bar control `wifi` shows the choice **Radio: Off \| 2.4 GHz \| 5 GHz \| DECT** next to the menu while it is chosen, see `control`, #271) |
| host | `x-domusvox-states` | `openings`: `{ "<door, window or furniture id>": { open, tilted?, position? } }`, the live state of doors, windows and gates, e.g. from contact sensors. The 3D view shows doors and gates swung open (by `position`, 0–100, if given), windows with their sash open or tilted, garage doors up. Optional `lights`: `{ "<furniture id>": { on, level? } }` (`level` 0–100): a light that is on glows warm, and so does the floor of the room it stands in. A light that is no furniture in the plan (a ceiling light) can be given by its own id with `at: { x, y }` in cm and optionally `floor` (a level): the room at that point glows. Optional `shutters`: `{ "<window id>": <how far open, 0–100> }`: a roller shutter hangs on the outside of that window, down from the top by what is not open (0 is all the way down, 100 all the way up and not drawn). Optional `sun`: `{ azimuth, elevation }` in degrees (azimuth clockwise from north, elevation above the horizon), where the sun stands now; the host computes it from place and time, the 3D view puts its light and sky there, turned by the plan's `north`. Optional `alerts`: `{ "<door, window or furniture id>": { kind: "doorbell" } }` while a doorbell rings: a round amber marker with a bell stands 2.5 m above that door and breathes slowly (steady with reduced motion), drawn over everything so it shows from any side; a bell that is no element of the plan can be given by its own id with `at: { x, y }` in cm and optionally `floor` (a level). `signal: "talking"` instead shows a steady blue marker with a speech bubble while someone talks on that intercom. `label` (up to 60 characters) stands under the marker in words, e.g. "Garden gate rings", so colour is never the only sign. At most 20; other kinds are ignored for now. Each message replaces the previous states; they are only shown and never saved with the plan. |
| host | `x-domusvox-marks` | `marks`: `[{ id, level, points: [[x, y], …], closed?, tone, label? }]` in metres on the plan, `level` the floor (0 ground floor); `tone: 'frame'` draws a dashed line that walls snap to while drawn (an outline the house may fill, a lot boundary), `tone: 'problem'` a red band with its label (the part of a room that sticks out), `tone: 'escape'` a green dashed line with an arrow at its last point (an escape route, as on an escape plan; walls do not snap to it), `tone: 'hint'` a small dot with "!" at the middle of its points (one point is enough) and its label as one short line beside it, red with `severity: 'error'`, else amber (#201: calm hints while drawing). Optional `focus`: the id of a mark to show; the editor switches to its floor and centres on it. Each message replaces the previous marks; they are only drawn, never saved, exported or selectable. |
| host | `x-domusvox-overlay` | What the host computed about the house, drawn over it in the 3D view (#264) and in the 2D plan (#271: room colours and grids above the room fills and below the walls, arrows and labels on top); positions in cm on the plan, `floor` a level of the building shown (the floor on view when left out). Optional `rooms`: `[{ id \| at, floor?, color, opacity? }]`, a room found by its id or by a point `at` inside it, its floor covered in `color` (`#rrggbb`) at `opacity` (0–1, default 0.35); at most 200. Optional `grids`: `[{ floor?, origin, cell, cols, rows, cells, height? }]`, a grid of square cells `cell` cm wide (5–1000) from `origin` (smallest x and y), `cells` one colour per cell row by row (`#rrggbb`, `#rrggbbaa` or `null`), lying `height` cm above the floor (default 2; e.g. 110 for a section at head height); at most 4 grids and 40 000 cells in all. Optional `arrows`: `[{ floor?, from, to, color?, height? }]`, flat arrows (default height 4 cm); at most 200. Optional `labels`: `[{ floor?, at, text, height? }]`, a small card with up to two short lines (the first bold), seen from every side (default height 120 cm); at most 100. Everything is see-through to taps, drawn on the floors on view only, and each message replaces the previous overlay; `{ kind: 'x-domusvox-overlay' }` alone clears it. Never saved. |
| host | `x-domusvox-view` | view mode: which floor to show. `floor` is a level of the open building (0 ground floor, the house's floor of that level, never a garage's) or `all` for all floors stacked. The view frames the house anew: its walls, rooms and furniture, not the plot around it. May come before the plan; it is then applied once the plan is read. Never saved. |
| host | `x-domusvox-links` | `links`: `[{ element, id, label }]`, what the host keeps about elements of the plan: `element` the id of a piece of furniture, door, window, wall, room, stair, column or line in the project, `id` the host's own id (letters, digits and `:._-`), `label` in the host's language, such as `Fuse box: Hallway board`. The properties of a selected element show its links under **Linked** (the host can rename it with `words`, key `hostLinks.title`), one button each; a tap is sent back as `open`. At most 2000. Each message replaces the previous links; never saved. |
| host | `x-domusvox-show` | `id`: an element of the plan as in `links`. The editor switches to its floor (and from 3D to the plan), selects it and centres the plan on it, about 3 m around it. Sent while a plan is being opened, it waits for that plan. An unknown id does nothing; the view mode ignores it. |
| editor | `changed` | v1: `project` and `revision`, at most once a second after autosaves, only when the plan differs from what the host has. Fork: with it `rooms` (`[{ id, floorId, inside, outline }]`: each room's outline and a point inside it, in cm) and `furniture` (`[{ id, width, depth, height }]`: each piece's size in cm, catalog defaults and scale applied), which the project alone does not state |
| editor | `done` | the same, when the user taps Done |
| editor | `loaded` | v1: the plan in `load` is open (`requestId`, `id` echoed). Fork: after a `plan`, also `project`, the openPlan3D project it became, so the host can add to it and send it back as a `project` (DomusVox puts the plot around the house this way). The plan as handed over is not reported again as `changed`. |
| editor | `error` | v1: `code` (`invalid-project`, `too-large`, `busy`, …) and `message` (in English, such as `Invalid project: floors[1].windows[5].wallId must refer to a wall on the same floor.`): a message could not be used. Nothing is loaded or saved. Fork: when the first plan cannot be opened, the editor page says so, and why, in the language of `settings.language`, instead of waiting on. The host should offer a way out, such as repairing and sending the plan again |
| editor | `x-domusvox-control` | A topic's bar choice (#271): `id` (`wifi`), `value` (`off`, `2.4`, `5`, `dect`). Sent once the plan is loaded and whenever it changes; `off` while no topic with that control is chosen. The host answers with an `overlay`, e.g. the Wi-Fi coverage of that band. |
| editor | `x-domusvox-open` | `id` (the host's id from `links`) and `element` (the element it belongs to): the person tapped that link in the element's properties. The host shows its own page for it. |
| editor | `x-domusvox-tapped` | view mode only: `element` (`room`, `door`, `window`, `furniture`), `id` (the element's id in the project; a tap on a wall, stair or floor names the room holding the point), `floorId`, `level` (the floor's level, 0 ground floor), `at` (`{ x, y }`, the point on the plan in cm). A turn or pinch is not a tap. |

### View mode

`/editor?embed=1&view=1` shows the plan in 3D only, for a wall tablet: no tool bars, panels,
help, shortcuts or editing. Touch or mouse turns and zooms; buttons for **Start** (back to the
opening view), floors, top view and see-through walls stay. The host sends the same `load`,
`states` and `marks` messages, and an `overlay` for room colours, grids, arrows and labels. A tap on a room, door, window or piece of furniture is reported
as `tapped`, so the host can open its own controls for it; the view itself changes nothing.

### Offering own objects

A host can offer objects of its own beside the built-in catalog, e.g. furniture from its packages.
`catalog` is a list. Its entries are cards like the catalog's own, with a preview drawn from their
model, a favorite heart and their `category` as a small label; search lists them in one grid with
the built-in objects, and they can be clicked (placed in the middle of the view) or dragged onto the
plan. A piece placed from an entry stays one card: the project's copy of its model is not listed
again under the project's own 3D models. `catalogTitle` names the host where an entry has no
`category`, in the host's language. Each entry:

| Field | Meaning |
| --- | --- |
| `id` | the host's identifier, letters, digits and `:._-` |
| `name` | shown on the card, in the host's language |
| `category` | optional small label, e.g. `Storage` |
| `width`, `depth`, `height` | size in centimetres |
| `model` | URL of a GLB (metres, Y up, front towards +Z), relative to the editor page or on an allowed origin; a host that keeps its models in the browser may hand them over as `blob:` URLs made on its own origin (`URL.createObjectURL`), valid while its page is open |
| `sha256` | hex digest of the GLB; the editor refuses a model that does not match |
| `license`, `attribution`, `sourceUrl` | optional, kept with the model |
| `colors` | optional parts whose colour people choose: `[{ slot, name, options: [{ name, color }] }]`; `slot` names a material in the GLB (e.g. `body`, `front`), `color` is `#rrggbb`, the first option is the default |
| `parts` | optional parts people switch on or off: `[{ node, name, on }]`; `node` names a node in the GLB (e.g. `backrest`), `on` says whether it shows when placed; at most 8 |
| `variants` | optional looks of the object, one GLB each: `[{ key, name, model, sha256 }]`, the first being the entry's own `model` and `sha256`; at most 12 (e.g. closed, mirror or glass fronts) |
| `doors` | optional doors across the front (+Z in the GLB), of equal width, left to right seen from the front: `{ swing: ['left', 'right'] }` gives each leaf's hinge side, `{ slide: 2 }` the number of sliding panels; at most 8. The plan draws each swinging leaf open with its swing, so people see the room it needs in front, and sliding panels as tracks |

Entries that miss a field or point elsewhere are left out. With `variants`, the properties of a placed piece offer its looks (**Look**); choosing one fetches that GLB once, checks its digest, keeps it in the project and shows the piece in it, keeping its place, size, colours and parts, as one Undo step. Without the host, the looks already kept in the project stay to choose from (`variant: { group, key, name }` on the custom model). With `parts`, the properties show a switch per part (**Parts**) and the piece keeps its choice in `parts` (node → shown); the 3D view hides switched-off nodes after fitting the model, so the piece keeps its size. With `colors`, the properties of a placed piece offer a row of swatches per part, and the 3D view recolours only that material (`slotColors` on the furniture item). When someone places an object, the
editor fetches the GLB, checks its digest and keeps it in the project as a custom model with its
licence and source, so the project stays complete when it is exported or opened elsewhere. The
placed piece keeps the entry's `id` as `hostId` (`floors[].furniture[].hostId`), so the host knows
which of its objects each piece is when the project comes back in `changed` (DomusVox #200).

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
      { type: 'openplan3d', version: 1, kind: 'load', plan: myPlan, settings: { language: 'de' } }, location.origin);
    if (m.kind === 'changed') keep(m.project);
    if (m.kind === 'done') { keep(m.project); frame.remove(); }
  });
</script>
```

[DomusVox](https://github.com/motom001/domusvox) is the first app to embed the editor this way.

## Version history when embedded

The clock in the top bar lists earlier states of the plan. Embedded, the editor keeps more of
them than standalone: one when the plan is opened (and the stored state from the last visit, if
it differs), and one after a save at most once a minute while drawing, up to 60 per plan. Going
back to one loads it like any edit, so the host receives it as `changed`. The version history
outlives the page when the host sends the same `id`.

Undo and Redo outlive it too. A host usually closes the editor's frame when the person looks at
something else, and opens it again later, or the page is reloaded. The editor keeps its Undo and
Redo steps in this browser per `id` (IndexedDB database `openplan3d-undo`, written a moment after
each step), and a `load` with a `project` under that `id` brings them back, so **Last steps** and
Undo carry on where the person left. A `load` with a `plan` is a plan converted afresh and
starts without steps. Steps of a plan not opened for 30 days are removed.


## The whole plot

A `project` may hold several buildings on one plot, shaped like the IFC tree Site → Building →
Storey. All fields are optional; a project without them is one building, as before.

| Field | Meaning |
| --- | --- |
| `buildings` | `[{ id, name, ifcClass?: 'IfcBuilding', locked?, links? }]`: the buildings on the plot (house, carport, outbuilding). A `locked` building is shown but cannot be switched to or changed. A link building (bridge, covered walkway, carport between two buildings) has `links: [a, b]`, the ids of the two other buildings it joins; **Joins** in the building menu sets them, the plan draws a dotted line to each. Removing a joined building drops the link and keeps the link building. |
| `floors[].buildingId` | The building a floor belongs to. A floor without one, or with an unknown one, belongs to the first building. Stairs, slabs, floor heights and the floor below stay inside a building. |
| `site.areas` | Garden areas on the plot (#243): `[{ id, name, kind, points, valveId? }]`, `kind` `lawn`, `bed`, `path`, `watering`, `terrace` or `driveway` (the last two from #336; older versions refuse them), `points` the corners in cm (at least three), `valveId` for a watering zone: the id of the item on the plot's level that waters it (a valve, a watering controller a host offers). Added in the plot's Build tab (#336) and named in the plot menu, corners dragged on the plan like the boundary's. Watering lines are service lines of kind `water` with run `ground`. |
| `floors[].roof` | `{ shape, pitch, upperPitch?, overhang?, ridge?, color? }`: the roof on top of this floor's walls (#230). `shape` is `gable`, `halfHip` (a gable hipped back at the top), `hip`, `shed`, `flat`, `pyramid` or `mansard`; `pitch` in degrees (0 to 80; for a mansard the steep lower part, `upperPitch` the top); `overhang` in cm past the walls (default 40); `ridge` `x` or `y` on the plan, by default along the longer side; `color` as `#rrggbb`. It covers the rectangle around the floor's walls and starts at the top of the highest wall, or at `eaveHeight` when set: cm above the floor where the eaves rest on the outer walls, the top of an attic's knee walls (#796), so the roof does not float on a taller inner wall; walls at least that high then carry it. In 3D it shows over the stacked floors and on the other buildings, not over a single floor being edited. On the plan it shows from above as on a site plan: the eaves outline dashed, ridges, hips and breaks as thin lines; the other buildings' roofs always (all of them on the plot's level), the own roof only on the floor that carries it. Selected like any element (#348) with a press on its overhang on the plan or on the roof in 3D; its values then show in the properties, the pitch also in percent and measured from two heights. Not exported. `overhangs` (`{ top?, bottom?, left?, right? }` in cm, #348) sets the overhang of single sides of a gable, lean-to or flat roof in place of `overhang` there: eaves and verges apart; the ridge stays over the middle of the walls, so a longer eave ends lower. Other fields are kept. An IFC host maps it to an `IfcRoof` in that storey. `gutters` lists the sides of the plan rectangle with a gutter (`top`, `bottom`, `left`, `right`, #242); only sides where the roof ends at its eave get one, drawn as a half-round channel at the end of the overhang. An IFC host maps a gutter to an `IfcPipeSegment` `GUTTER` in a `RAINWATER` system. `fall` (`top`, `bottom`, `left`, `right`, #342) is the side a flat or lean-to roof drains to; a lean-to is low there, and its gutter goes there. |
| `floors[].partRoofs` | `{ [roomId]: roof \| null }` (#342): parts of a floor's rooms with nothing of the next floor up on them, such as an extension, get a roof of their own, flat with 10 cm overhang by default. A room id maps to a roof (same fields as `roof`) that replaces the default, or to `null` for no roof there. Worked out from the rooms each time; omitted when every part has the default. Shown in 3D on top of the floor's walls, and dashed on the plan of the floor and of the floor above, with an arrow to the side the water runs to. Rain lands on them like on other roofs. A floor that carries the building's roof has none. |
| `walls[].edge` | `bars \| glass \| metal \| parapet \| fence \| open` (#337): the wall is the free edge of a balcony, roof terrace or terrace, drawn as a railing, glass or metal panel, solid parapet, fence, or not at all (`open`, dashed on the plan). Drawn with **Balcony / terrace** in Build, or with **Use as roof terrace** on a part roof in the roof dialog, which draws it on the floor above. The area is a room with `roomType: "outdoor"`; outdoor rooms get no part roof and do not hide the part roof below. |
| `floors[].furniture[].drainsTo` | A downpipe (catalog `downpipe`, #242): the id of the item on the same floor it empties into, e.g. a `rain_barrel`, a drain or a pond; unset means the ground. |
| `floors[].furniture[].drainHeight` | A device with a drain (`sink_b`, `sink_k`, `toilet`, `shower`, `bathtub`, `washer`, `washer_dryer`, `dishwasher`): height of its drain outlet above the floor surface in cm, 0 to 200; unset means the usual height (sink 55, toilet 22, shower 0, bathtub 5, washing machine 60, dishwasher 50; usual values, not from a standard). Set in the item's properties. In the handoff format it is `objects[].drainHeight` in metres, like `sillHeight`. |
| `floors[].furniture[].plant` | `{ species?, planted?, water?, sun? }` on trees, bushes, hedges, flowers, beds, lawns and pot plants (#241): `species` free text (at most 120 characters), `planted` a year, `water` `low`, `medium` or `high`, `sun` `full`, `partial` or `shade`. Edited in the properties under „Plant“; empty fields are not stored. An IFC host maps a plant to an `IfcGeographicElement` with `VEGETATION`. |
| `activeBuildingId` | The building being edited. It follows the active floor (`activeFloorId`), which decides. |
| `site` | `{ id, name?, boundary: [{ x, y }, …], referenceHeight? }`: the plot boundary on the plan in cm, drawn as a green dash-dot line and edited on the plot's level with the select tool (drag a corner, drag a side's middle handle to add one, double-click a corner to remove it; **Add plot boundary** starts from a rectangle around everything); `referenceHeight` (metres above sea level of the plan's zero) is only passed through. Any further field (terrain, items, links of later stages) is kept as it is. |
| plot level | A floor whose `buildingId` is the site's id is the plot itself: garden walls and fences (`walls`), paved areas and beds (`rooms`), lamps, trees and mailboxes from the catalog (`furniture`, `entourage`), pipes in the ground (`serviceLines`), also beyond the boundary (the street). One at most, level 0. **Edit plot** in the floor menu makes it; the plot is then first in the building list and has no floor list of its own. `activeBuildingId` is the site's id while it is edited. |
| new buildings | **Add building** in the floor menu offers an empty building, a carport (posts), a garage (walls and garage door) and a garden shed. Each gets one ground floor, placed 2 m right of everything on the plan. On the plot level, dragging a building with the select tool moves all its floors; ids stay the same, only coordinates change. Locked buildings stay put. |
| `site.location` | `{ lat, lon }` in degrees (north and east positive): where the plot lies, for **Sun by place and time** in the 3D lighting panel (#205). The editor rounds it to two decimals (about a kilometre) and only reads it; people can type another place in the panel, which is not saved. Without it the panel starts from an example place in central Germany. |
| `site.terrain` | `{ points: [{ id, x, y, z }] }`: height points of the ground, `x`/`y` on the plan and `z` above the plan's zero, all in cm; ids stay when a point moves. Between them the ground runs in triangles (shown green in 3D). On the plot level, double-click bare ground to add a point at the ground's height there, drag it to move it, double-click it to remove it; heights are typed in the plot menu. Other fields of `terrain` are kept. Buildings do not yet follow the ground. |

**Light and shadow (#205).** In the 3D lighting panel, **Sun by place and time** puts the sun where it
stands at the plot's place on a chosen day and time (spring, summer and winter buttons jump to the
equinox and the solstices). While it is on it wins over the host's `states.sun`; switching it off
or choosing a preset goes back. The sun's shadow covers everything in the scene, so buildings,
roofs and trees throw shadows across the whole plot. Lamp posts and bollard lights from the catalog
light up at night (sun below 2°, or the night preset); the first three lamp posts throw shadows.
While a building is edited, the plot's trees and lamps stand around it, so its windows show the
street lamp at night.

The editor shows the building being edited and draws the other buildings grey and out of reach
beside it: in the plan the floor on the same level (else the highest one below), in 3D all their
floors at their own elevation. The building list sits left of the floor list once there are two
buildings; **Add building** is in the floor menu. Ids are never changed; new buildings and floors
get new ids. The editor hands back the whole project as before.


**Let it rain** (#244): the plot menu has „Let it rain“ (light 2, heavy 20, storm 40 mm per hour). Water runs down the steepest slope of the terrain triangles, along building walls and valleys, and stops in low spots or leaves the ground; roofs with gutters hand their water to downpipes, a downpipe that drains into a rain barrel fills it. The plan and the 3D view show flow lines and low spots, the menu says where most water collects and when a barrel is full. It is shown only, never saved, and is a rough estimate, not a drainage plan.

## Service lines

`floors[].serviceLines[]` are pipes, cables and conduits (#83): `{ id, kind, points, height, run?, diameter?, content?, note?, junctions?, breaks?, connection?, suggested? }`. Fork: `medium` on a line of kind `water` says what it carries (#340): `cold` or `hot` drinking water, or `waste` water. It sets the colour (blue, rose, brown) and, for waste water, the usual diameter (5 cm). Unset is water in general; on another kind it is ignored. Older versions refuse a file that uses it. The layers stay per kind, so all water lines share the Water layer. Fork (#343): `medium` `rain` is rainwater (teal, 12.5 cm unless `diameter` says otherwise): gutters, downpipe connections and pipes to a cistern. `run` `eave` puts a line along the eave at the top of the walls, as a gutter; in 3D such a rainwater line is an open channel, `profile` `halfRound` (default) or `box`, its nominal size in `diameter`. `fall` (`start` or `end`) is the end the water runs to, on any line; the plan shows it as an arrow, and a downpipe (`furniture[]` with `catalogId` `downpipe`) within 50 cm of that end on the same floor or the plot is the one the gutter drains into. A downpipe's diameter is its `width` and `depth`. Under Build, the Rainwater section offers Gutter, Downpipe and Rain barrel. Older versions refuse a file with these values.

`floors[].risers[]` are risers (#340), lines that run straight up through floors of one building: `{ id, kind, medium?, position, toFloorId, diameter?, outlets?, note? }`. A riser is kept on its lowest floor and reaches up to `toFloorId`; every floor in between shows it at `position`, with an arrow up where it starts, down where it ends, both ways where it passes. `outlets` says where it comes out on a floor: `{ floorId: height }`, the height in cm above that floor's surface. A `toFloorId` that is not a floor of the same building (deleted, say) makes the riser end on its own floor when the file is read. Lines drawn near a riser start or end on it. Older versions drop nothing but do not show risers. In the editor: **Place a riser** under the line tool; its card sets the floors and outlets.
