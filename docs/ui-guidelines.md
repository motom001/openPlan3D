# Rules for controls

A short set of rules for how buttons, links, menus, toggles and messages look and behave in
OpenPlan3D. They are for people who design or build a screen, and for coding assistants (see
[AGENTS.md](../AGENTS.md)). Follow them for new screens; bring an old screen in line when you
change it anyway.

The reader we design for is someone who draws their own home and is not an IT person. When a rule
and a deadline disagree, keep the rule and make the screen smaller.

## The rules

1. **Links go somewhere, buttons do something.** A button never only opens another page; a link
   never changes the plan or a setting.
2. **A frame means it can be pressed.** Labels, states and values have no frame. "Saved" is a
   state, so it is plain text and never sits like a button next to real buttons.
3. **Words before symbols.** An icon stands next to its text, not instead of it. Icon-only is fine
   only for universally known symbols in a tight row (undo, redo, close), and those still get an
   accessible name and a tooltip.
4. **Each function in one place.** Snapping, layers, zoom to fit and similar settings appear once.
   A shortcut or a context menu may repeat a function, but no second panel or bar.
5. **Feedback where the person looked last.** A short confirmation appears at the control that was
   pressed and goes away on its own. A problem stays until it is solved, says in words what
   happened and what to do, and never blocks drawing.
6. **Undo instead of "Are you sure?".** No confirmation dialog for a step that can be undone. After
   a large change, show a notice with an Undo button. Ask first only for steps that cannot be
   undone (deleting a saved project, overwriting a file).
7. **One main button per area.** It is filled; every other button in that area is outlined or plain.
8. **Never ask twice for the same fact, and never ask what the app can find out.** Show the
   assumption instead, with a way to change it.
9. **Hints at the moment they fit.** A hint appears when the person reaches the situation it is
   about, and closes when the view or the tool changes.
10. **Touch works as well as a mouse.** Targets are at least 44 px on touch screens and at least
    36 px with a mouse. Nothing needs hover or a keyboard to be reachable.
11. **No hard-coded text.** Every string goes into the locale files; default names (rooms, floors,
    copies) are in the interface language.
12. **Accessible by default.** WCAG 2.2 AA is the minimum: text contrast 4.5:1, frames and focus
    rings 3:1, a visible focus, never colour alone to carry meaning, and a name for every control
    a screen reader reaches.

## Which control for what

| Element | Use it for | How it looks | Notes |
|---|---|---|---|
| Main button | The one action an area exists for (Save in a dialog, Place) | Filled, accent colour, text with optional icon | At most one per area |
| Button | Any other action | Outlined or plain, text with optional icon | Disabled buttons say why in a tooltip |
| Icon button | Well-known actions in a dense row (undo, redo, close) | Icon only, no frame until hover or focus | Needs `aria-label` and a tooltip |
| Link | Going to another page, a help article or a file | Underlined text, no frame | Never changes data |
| Toggle | A setting that takes effect at once (snapping, show furniture) | Switch with its label beside it | No Save button needed |
| Checkbox | Choices that take effect when a dialog is confirmed | Box with its label | Use a toggle if it takes effect at once |
| Segmented control | Two to four exclusive views or modes (2D / 3D, Look / Edit) | Joined buttons, the chosen one filled | Stays in the same place in every view |
| Menu | Five or more related actions (Open, back up, export) | Button with a down arrow, list of text entries | Group entries with a divider, no nested menus deeper than one |
| Field | A number or a name | Label above or left, unit inside the field | Accepts the units the plan uses; shows the corrected value, never an error for a typo the app can fix |
| Notice | Short feedback after an action ("Saved", "Copied") | Small text near the control, fades after a few seconds | Never blocks; offers Undo after large changes |
| Problem message | Something the person has to fix | Stays visible, in words with what to do | No codes without words |
| Hint | A tip for the current situation | Small, calm, with a close button | Closes when the view or tool changes |
| Dialog | A step that needs several inputs together, or cannot be undone | Title, content, one main button, Cancel | Escape and a click outside cancel; focus returns to the opener |

## For coding assistants

- Build new screens from these rules and the table. If an element is missing here, pick the
  closest one and mention it in the pull request.
- Add new behaviour in a new component; do not grow large files further.
- Add every new string to all locale files in `src/lib/i18n/locales/`.
