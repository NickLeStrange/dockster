# Developing Dockster

| File | What it does |
|---|---|
| `extension.js` | Turns the dock on and off; the API for other extensions |
| `dock.js` | Layout, contents, stretching, the overview, drag and drop |
| `appIcon.js`, `iconImage.js`, `iconColour.js`, `buttons.js` | An app's icon: clicks, its picture at two sizes, colours, mouse buttons |
| `indicators.js` | The marks of running apps, in ten styles |
| `zoom.js` | Icons growing under the pointer |
| `pinned.js`, `appGroups.js` | What is pinned, as lists; app folders and their stacks |
| `dragPreview.js` | Where a dragged icon will go, shown while dragging |
| `progress.js`, `progressBar.js` | What apps and file copies are busy with; the bar that shows it |
| `widgets.js`, `widget.js` | The widgets, and what they have in common; the clocks, calendar and trash |
| `meters.js`, `usage.js` | The performance meters, and where their numbers come from |
| `tray.js`, `workspaces.js` | The system tray; the workspace switcher |
| `faces.js`, `dates.js` | How the calendar, clocks and meters look, and dates as text; also used by the settings window |
| `fileDrops.js` | Files dragged from other apps onto a pinned folder |
| `folders.js`, `stack.js` | Pinned folders; what fans out above a folder of either kind |
| `separator.js` | The dividers between sections, in five styles |
| `previews.js` | Window previews and names on hover |
| `autohide.js` | When the dock hides |
| `minimize.js`, `effects.js` | Minimising into the dock: taking it over from GNOME and drawing it; how each effect looks |
| `backdrop.js` | The background, in a shape Blur my Shell recognises |
| `menu.js`, `uninstall.js` | The menus, also for locking and shutting down; uninstalling apps |
| `prefs.js`, `schemas/` | The settings window and the settings |

## Testing
`just lint` takes seconds. `just test` installs the dock with its installer and drives it in two headless GNOME Shells:
this PC's, in a sandbox, and the one in a Fedora container (`just test-image` builds it, once). `just test-scales` does
the same at display scales from 100 to 200 %. Results and screenshots are in `output/`. The tests never touch the
session you are in. Try an animation on a PC with 3D acceleration too: the tests draw in software.

## Adding a minimise effect
An effect is a function in `effects.js` from progress (0 to 1) to the pieces of the window to draw. Add it to `EFFECTS`,
to the choices in the schema, to `MINIMIZE_EFFECTS` in `prefs.js`, and to [the guide](guide.md#minimise-effects).
`just test` then checks its shape on every side of the screen and takes pictures of it.

## Adding to an app's menu from another extension
```js
const dock = Main.extensionManager.lookup('dockster@nicklestrange.github.io')?.stateObj?.api;
dock?.addMenuProvider({
    id: 'my-extension',
    order: 70, // built in: windows 10, launch 20, pin/properties/uninstall 50-60, quit 90
    build(ctx) { // app, windows, icon, dock, menu, addAction(label, callback), addItem(item), close()
        if (ctx.windows.length)
            ctx.addAction('Do something', () => doSomething(ctx.app));
    },
});
// in disable(): dock?.removeMenuProvider('my-extension');
```

## Good to know
- GNOME 50 and 51 differ in the names of mouse buttons (`buttons.js`), how a window is maximised, and reduced motion.
- GNOME starts its own minimise animation first; Dockster takes the window over from it. Where GNOME wouldn't animate,
  nothing changes.
- `just pack` makes the zip for extensions.gnome.org.
- After changing a setting, run `just pictures` and update the guide; `just lint` compares the two.
