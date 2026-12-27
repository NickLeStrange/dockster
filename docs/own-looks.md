# Make your own look for a widget
Every widget on Dockster can have a look that you made: with your own picture, a moving GIF, your colours, or all of them together.
You don't need to write any code.

- [Make one in the settings](#make-one-in-the-settings)
- [What your pictures need](#what-your-pictures-need)
- [Make it move](#make-it-move)
- [Change it, share it or delete it](#change-it-share-it-or-delete-it)
- [What each widget can show](#what-each-widget-can-show)
- [For designers: a look as a folder](#for-designers-a-look-as-a-folder)
- [When something isn't right](#when-something-isnt-right)

## Make one in the settings
1. Right-click an empty part of the dock and choose **Dockster Settings…**.
2. On the **Widgets** page, click the row with a widget's look, such as *Digital clock look*.
3. Click **Make your own** at the top left.

![Making a look for the digital clock, with a picture of it at the top](images/settings-look-maker.png)

4. Give it a name, and put together what you like. The picture at the top shows it right away.
5. Click **Save**. The widget on your dock has it at once.

You can use any of these, or all of them. They lie on top of each other, in this order:

| Part | What it is |
|---|---|
| **Tile** | A plain background in one colour, with corners as round as you want |
| **Pictures** | One of your own, still or moving. Some widgets can have more than one, such as a bell with another picture while notifications wait |
| **Level** | Only for meters: a bar, a column or a ring that fills up |
| **Text** and **Second text** | What the widget has to say, such as the time. You choose the colour, font, size and place |
| **Hands** | Only for clocks: hands that show the time |

![Choosing the texts](images/settings-look-maker-texts.png)

**Width** says how wide the look is for its height. 1 is square, and 2 is twice as wide as it is high. For a look on your desktop,
you also choose how high it is.

The start menu, the system tray, background apps and the cards on your desktop put their own icons on your look. *Size of the icon*
sets how big those are.

## What your pictures need

| | |
|---|---|
| **Kinds of file** | PNG, JPEG, SVG, WebP or GIF |
| **Best size** | 256 by 256 pixels. Larger ones are made smaller by themselves |
| **Background** | See-through looks best on a dock. PNG, SVG, WebP and GIF can have that, JPEG can't |
| **Shape** | Any shape. Its shape is never stretched. A square one fits most widgets |
| **Largest file** | 30 MB |
| **Moving pictures** | Up to 60 pictures after each other. If a GIF has more, some are left out |

**Leave a little room round the edge,** about one part in twenty, so your picture doesn't touch the ones beside it.

**Only use pictures you may use:** ones you made, or ones whose maker allows it. That matters most when you share your look.

## Make it move
There are three ways, and you can use them together:

- **Choose a GIF.** It moves just as it does elsewhere.
- **Choose several pictures at once.** They show one after another, in the order of their names, such as *cat-1.png*, *cat-2.png*,
  *cat-3.png*. *Seconds for all pictures* sets how long it takes before they start again.
- **Choose something under *How it moves*.** Your picture or text then swings, floats, slides, breathes, shakes, spins or blinks.

**For a movement without a jump,** let the last picture lead back to the first, as if they stand in a circle.

A look that moves is on the **Animated** page of the list, and one that doesn't is on the **Still** page. It follows the same rules as
[the other looks that move](guide.md#looks-that-move): it stands still when you can't see it, and while your computer saves power.

## Change it, share it or delete it
Your own looks come first in the list. Below each are three buttons.

![Your own look in the list, with its three buttons](images/settings-choose-own-look.png)

- **The pencil** opens it again, to change it.
- **The arrow** saves a copy in a folder you choose. Give that folder to a friend, or keep it.
- **The bin** deletes it. The widget goes back to the look it had before.

**Got a look from somebody else?** Click the folder at the top of the list, beside *Make your own*, and choose the folder of the look. If
it came as a zip file, unpack that first. A look is only pictures and a description. It can't run anything on your computer.

Your looks are part of [your backups](guide.md#backups).

## What each widget can show

| Widget | Texts | Moments with a picture of their own |
|---|---|---|
| Both clocks | Time, day of the week, day of the month, month, year, date | |
| Calendar | Day of the week, day of the month, month, year, date | |
| Weather | Temperature, highest, lowest, kind of weather, place | Clear, partly cloudy, cloudy, showers, rain, thunderstorm, snow, fog, windy, at night |
| Meters | Name, value | When it's nearly full |
| Notifications | | While notifications wait, while Do Not Disturb is on |
| Trash | | While it's empty, while it's full |
| Workspaces | Number | The one you're on |
| Music | Song, artist | While music plays, while it's paused |
| Cards on your desktop | Name, what there is to tell | |
| Start menu, tray, background apps, notes, clipboard, passwords, screenshots, magnifier | | |

A look is made for one kind of widget. One for a clock works for both clocks, on the dock and on the desktop, but not for the trash.

## For designers: a look as a folder
This part is for people who like to write a look by hand, which gives you more freedom. Everybody else can skip it.

A look is a folder with a file called `look.json` and the pictures it uses. The quickest start is to make a look in the settings, save a
copy in a folder, and change that. Then open it with the folder button.

```json
{
  "name": "Night train",
  "widget": "clock",
  "width": 2,
  "parts": [
    {"box": true, "colour": "#1a1a2e", "round": 0.4},
    {"picture": "train.png", "frames": 12, "columns": 4, "seconds": 1.2, "width": 1},
    {"text": "{time}", "x": 1, "y": 0.2, "width": 0.9, "height": 0.6, "colour": "#ffd166"}
  ]
}
```

**The whole look**

| Name | What it is |
|---|---|
| `name` | What it's called, in the list |
| `widget` | `clock`, `calendar`, `weather`, `meter`, `notifications`, `trash`, `button`, `start`, `tray`, `workspaces`, `apps` or `card` |
| `width` | How wide it is, when its height is 1. From 0.3 to 6 |
| `height` | On the desktop: how many icons high it is. From 0.5 to 8 |
| `icon` | For `start`, `apps` and `card`: where the widget's icon goes, as `[left, top, size]` |
| `icons` | For `tray`: three of those |
| `parts` | What it's made of, from back to front. From 1 to 24 |

**Each part** is one of these five:

| Part | What goes with it |
|---|---|
| `"picture": "file.png"` | For a moving one: `frames` (up to 120), `columns` and `seconds`. All frames are in one PNG, in rows, from the top left |
| `"box": true` | `colour`, `round` (0 to 1), `line` (how thick, for only an outline) |
| `"text": "{time}"` | `colour`, `font`, `weight` (100 to 1000), `align` (`left`, or in the middle) |
| `"hand": "hour"` | Or `minute`, or `second`. `colour`, `thickness` |
| `"level": "ring"` | Or `bar`, or `column`. `colour`, `thickness` |

**Every part** can also have:

| Name | What it is |
|---|---|
| `x`, `y`, `width`, `height` | Where it is. The look is 1 high, so `0.5` is halfway down. Without these, it fills the look |
| `opacity` | 0 can't be seen, 1 is solid |
| `move` | `sway`, `float`, `slide`, `breathe`, `shake`, `spin` or `blink` |
| `pace` | How many seconds one such movement takes |
| `strength` | How strong it is. 1 is normal |
| `when` | Only show it then, such as `"waiting"`. With `!` in front: only when that isn't so. A list means all of them |

**Colours** are written as `#3584e4`. Leave the colour out, and it's white on a dark dock and dark on a light one.

**Words in texts:** `{time}`, `{hours}`, `{minutes}`, `{half}` (AM or PM), `{weekday}`, `{day}`, `{month}`, `{year}` and `{date}` for a
clock; the last five for a calendar; `{temperature}`, `{high}`, `{low}`, `{conditions}` and `{place}` for the weather; `{name}` and
`{value}` for a meter; `{number}` for workspaces; `{name}` and `{detail}` for a card. You can put other words around them. A text can
have 80 letters.

**Words for `when`:** `clear`, `partly`, `cloudy`, `showers`, `rain`, `storm`, `snow`, `fog`, `wind`, `day` and `night` for the weather;
`high` for a meter; `waiting` and `quiet` for notifications; `empty` and `full` for the trash; `current` for workspaces.

A look you wrote by hand has no pencil in the list. Change its folder, open it again, and delete the old one.

## When something isn't right
**A message appears when I open a look.** It says what's wrong and in which part, counted from the top. Often a picture is missing from the folder.

**My text is very small.** It's made smaller until it fits. Make the look wider, or show less.

**My picture is small, with room beside it.** Then its shape differs from the look's. Change *Width* until it fits.

**It doesn't move.** See [Looks that move](guide.md#looks-that-move): animations may be off for your whole computer, or Power Saver is on.
