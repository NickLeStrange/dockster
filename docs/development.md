# Developing Dockster

The extension is in `dockster@nicklestrange.github.io/`. `dock/` runs in GNOME Shell, `prefs/` in the settings window, and
`shared/` in both, so nothing there may use the libraries of either (`just lint` checks).

| File | What it does |
|---|---|
| `extension.js`, `prefs.js` | Turn the dock on and off, with the API for other extensions; open the settings window |
| **`dock/`** | |
| `dock.js` | Puts the contents together and passes on what the settings say |
| `placement.js`, `backdrop.js` | Where the dock is, its size and stretching; its background, in a shape Blur my Shell recognises |
| `autohide.js`, `overviewDash.js` | When the dock hides; standing in for GNOME's dash in the overview |
| `item.js`, `popup.js` | What everything clickable on the dock has in common, and all its menus |
| `appIcon.js`, `showApps.js`, `appGroups.js`, `folders.js` | Apps; Show Apps and the power menu; app folders; pinned folders |
| `apps.js`, `buttons.js`, `iconImage.js`, `iconColour.js` | What a click on an app does; mouse buttons; an icon's picture at two sizes, and its colour |
| `stack.js` | What fans out above a folder of either kind |
| `iconDrops.js`, `dragPreview.js`, `pinned.js` | Dragging icons; showing where they will go; what is pinned, as lists |
| `fileDrops.js`, `files.js`, `launcher.js` | Files dragged from other apps; reading folders without holding up the desktop; opening files |
| `menu.js`, `dockMenu.js`, `browserTabs.js`, `uninstall.js` | An app's menu; the dock's own; a browser's tabs; uninstalling apps |
| `indicators.js`, `progress.js`, `progressBar.js` | The marks of running apps; what apps are busy with; the bar that shows it |
| `previews.js`, `zoom.js`, `separator.js` | Window previews and names; icons growing; the dividers |
| `minimize.js`, `effects.js` | Taking minimising over from GNOME and drawing it; how each effect looks |
| `widgets.js`, `widget.js` | The list of widgets, and what they have in common |
| `clocks.js`, `trash.js`, `tray.js`, `workspaces.js`, `meters.js`, `usage.js` | The widgets, and where the meters' numbers come from |
| **`shared/`** | |
| `gradients.js`, `colours.js`, `shapes.js`, `faces.js`, `dates.js` | Drawing gradients; colours; rounded boxes; the calendar, clocks and meters; dates as text |
| `accessibility.js`, `defaults.js`, `limits.js` | Switching browser tabs on and off; restoring the defaults; limits |
| **`prefs/`** | |
| `dockPage.js`, `lookPage.js`, `widgetsPage.js` | The three pages |
| `rows.js`, `colours.js`, `apps.js`, `choices.js` | Kinds of rows; colours and gradients; choosing an app; the names of all choices |

## Testing
`just lint` takes seconds. `just test` installs the dock with its installer and drives it in two headless GNOME Shells:
this PC's, in a sandbox, and the one in a Fedora container (`just test-image` builds it, once). `just test-scales` does
the same at display scales from 100 to 200 %. Results and screenshots are in `output/`. The tests never touch the
session you are in. Try an animation on a PC with 3D acceleration too: the tests draw in software.

## Pictures and recordings
- `just pictures` takes the pictures of the settings window.
- `just gifs` records the GIFs. `tests/dockster-demo@…/extension.js` plays each scene in a headless GNOME Shell, with this
  PC's apps and without its files. The scene with tabs needs Firefox.

## Adding a minimise effect
An effect is a function in `dock/effects.js` from progress (0 to 1) to the pieces of the window to draw. Add it to `EFFECTS`,
to the choices in the schema, to `MINIMIZE_EFFECTS` in `prefs/choices.js`, and to [the guide](guide.md#minimise-effects).
`just test` then checks its shape on every side of the screen and takes pictures of it.

## Adding to an app's menu from another extension
```js
const dock = Main.extensionManager.lookup('dockster@nicklestrange.github.io')?.stateObj?.api;
dock?.addMenuProvider({
    id: 'my-extension',
    order: 70, // built in: windows 10, tabs 15, launch 20, on-top 40, pin/properties/uninstall 50-60, quit 90
    build(ctx) { // app, windows, icon, dock, menu, addAction(label, callback), addItem(item), close()
        if (ctx.windows.length)
            ctx.addAction('Do something', () => doSomething(ctx.app));
    },
});
// in disable(): dock?.removeMenuProvider('my-extension');
```

## Good to know
- GNOME 50 and 51 differ in the names of mouse buttons (`dock/buttons.js`), how a window is maximised, and reduced motion.
- GNOME starts its own minimise animation first; Dockster takes the window over from it. Where GNOME wouldn't animate,
  nothing changes.
- `just pack` makes the zip, for releases and for extensions.gnome.org.
- After changing a setting, run `just pictures` and update the guide; `just lint` compares the two.
