# Make your own super theme
A super theme turns the whole dock into something else: a stone bar with glowing orbs, a wooden tray with cups, the bridge of a spaceship. This guide takes you from an empty file to a finished theme. You need a text editor and some curiosity, but no programming.

> [!TIP]
> **Rather click and drag?** With the **[Theme Designer](https://github.com/NickLeStrange/dockster-theme-designer)** you make a super theme without writing a line. [Download it](https://github.com/NickLeStrange/dockster-theme-designer/releases/latest/download/Dockster_Theme_Designer-x86_64.AppImage): it's an app in one file. This guide is for writing a theme as text, and explains every word of it.

> [!NOTE]
> Super themes are experimental. They're still being tested, and a theme you make now may need small changes later. Something odd? [Tell us](https://github.com/NickLeStrange/dockster/issues).

![The finished theme of this guide, as a taskbar](images/super-themes/step-10.png)

**Learn it step by step**
- [Before you start](#before-you-start)
- [How a theme works](#how-a-theme-works)
- [Step 1: a bar and a slot](#step-1-a-bar-and-a-slot)
- [Step 2: colours and materials](#step-2-colours-and-materials)
- [Step 3: a slot with depth](#step-3-a-slot-with-depth)
- [Step 4: show what is going on](#step-4-show-what-is-going-on)
- [Step 5: the clock and separators](#step-5-the-clock-and-separators)
- [Step 6: meters as orbs](#step-6-meters-as-orbs)
- [Step 7: the widgets](#step-7-the-widgets)
- [Step 8: fly-outs and menus](#step-8-fly-outs-and-menus)
- [Step 9: ornaments, without the work](#step-9-ornaments-without-the-work)
- [Step 10: corners for a taskbar](#step-10-corners-for-a-taskbar)

**Go further**
- [Your own pictures](#your-own-pictures)
- [Parts with settings](#parts-with-settings)
- [No two alike](#no-two-alike)
- [Bricks, planks and other patterns](#bricks-planks-and-other-patterns)
- [Comics and old games](#comics-and-old-games)
- [Make things move](#make-things-move)
- [Shaders](#shaders)
- [The radial dock](#the-radial-dock)
- [The top bar and the rest of GNOME](#the-top-bar-and-the-rest-of-gnome)
- [The windows of apps](#the-windows-of-apps)
- [Make room for windows](#make-room-for-windows)
- [Icons that grow, and a dock that stretches](#icons-that-grow-and-a-dock-that-stretches)
- [Glass, with Blur my Shell](#glass-with-blur-my-shell)
- [Reflections](#reflections)

**Look something up**
- [What a theme is made of](#what-a-theme-is-made-of)
- [What you can draw with](#what-you-can-draw-with)
- [Shapes](#shapes)
- [Sizes that work themselves out](#sizes-that-work-themselves-out)
- [States and texts](#states-and-texts)
- [Recipes](#recipes)
- [When something isn't right](#when-something-isnt-right)
- [Keep it fast](#keep-it-fast)
- [Share it](#share-it)

## Before you start
1. Right-click an empty part of the dock and choose **Dockster Settings…**.
2. Open **Colours and themes**. At the top is **Super themes**.
3. Turn on **Use a super theme**, and choose one you like under **Super theme**.
4. Next to **Make your own**, click **Copy and Edit**.

![The Super themes section of the settings](images/settings-super-themes.png)

You now have a copy that is yours, your dock wears it, and it is open in your text editor. **Each time you save the file, the dock changes with it**, usually within a few seconds. There is nothing to restart.

> **Tip:** Change one thing, save, look. That is all there is to it. If you make a mistake, a notification tells you which line it is on, and the dock keeps the last version that worked.

Super themes are for a dock or taskbar **at the bottom** of the screen. The meters, the clock and other widgets are only there if you have them on your dock: turn them on under **Widgets**. Widgets on the desktop keep their own looks.

To follow this guide from the start, empty the file and begin with step 1.

## How a theme works
Three ideas are enough to understand every theme.

**1. A theme is a list of things.** The dock has a *bar*. On it are *slots*, one for each app and widget. There can be *orbs* for meters, *corners* and *separators*. You say what each looks like, and Dockster puts them in the right places.

**2. Each thing is a stack of layers.** What you write first is at the bottom, what you write last is on top. It is like cutting shapes out of paper and laying them on each other.

**3. You say what it is made of, Dockster does the light.** You don't draw highlights and shadows. You say "a ring of gold", and it is lit, shaded and given a grain, sharp on every screen.

### Units
A slot is always **100 high**, whatever its size on your screen. So 50 is half a slot and 10 is a tenth. Everything grows and shrinks together, and you never have to think about pixels.

Places are counted from the **top left**: `x` goes to the right, `y` goes **down**.

```
(0,0) ───────── x ────────▶ (100,0)
  │   ┌───────────────┐
  │   │               │
  y   │    a slot     │
  │   │               │
  ▼   └───────────────┘
(0,100)                  (100,100)
```

### The rules of writing XML
- A thing starts with `<` and its name: `<plate …/>`. If nothing is in it, it ends with `/>`.
- If there is something in it, it is closed again by its name: `<slot> … </slot>`.
- What you say about it goes in quotes: `material="gold"`.
- `<!-- Notes for yourself look like this. The dock doesn't see them. -->`

## Step 1: a bar and a slot
This is a whole theme. Type it in, or paste it, and save.

```xml
<supertheme name="Lagoon">
  <material name="slate" dark="#0c1a20" base="#2f4a54" light="#a8c4c8"/>

  <dock height="124" slots-at="12" padding="16" gap="8">
    <plate w="w" h="h" round="24" material="slate" bevel="6"/>
  </dock>

  <slot for="*">
    <plate w="w" h="h" round="18" material="slate" bevel="4" carve="yes"/>
    <icon inset="16"/>
  </slot>
</supertheme>
```

![A plain slate bar with sunken slots](images/super-themes/step-1.png)

What it says:

| You wrote | It means |
|---|---|
| `<material …/>` | "Slate" is something to make things of. It has a colour in the shade (`dark`), one of its own (`base`) and one in the light (`light`) |
| `<dock height="124" …>` | The bar is 124 high. The slots start 12 from its top, so 12 are left below them: 12 + 100 + 12 = 124 |
| `padding="16"` `gap="8"` | 16 at both ends of the bar, 8 between two slots |
| `<plate w="w" h="h" …/>` | A solid piece, as wide (`w`) and as high (`h`) as what it is in |
| `round="24"` | How round its corners are |
| `bevel="6"` | How far its edge slopes. More looks thicker |
| `<slot for="*">` | How a slot looks. `*` means: for everything |
| `carve="yes"` | It is pressed in, not raised |
| `<icon inset="16"/>` | The app's icon goes here, with 16 of room on each side |

**Try it:** change `round="24"` to `round="62"`, save, and look at the ends of the bar.

## Step 2: colours and materials
Give colours a name and you only have to change them in one place. And real materials aren't smooth: they have a grain, they shine, their edges wear.

```xml
<colours>
  <colour name="foam" value="#d8fff4"/>
  <colour name="glow" value="#38e0c8"/>
</colours>

<light from="-115" height="46" colour="#eaffff"/>

<material name="slate" dark="#0a151b" base="#2b444e" light="#9dbcc2" grain="0.5" size="5" shine="0.3" gloss="16" wear="0.5"/>
<material name="brass" dark="#4a2c0c" base="#b98a3c" light="#fff0b8" grain="0.12" size="4" shine="1.1" gloss="26"
  patina="#2f8f78" patina-amount="0.45"/>
<material name="pearl" dark="#7f9aa0" base="#dbe9e6" light="#ffffff" shine="0.9" gloss="40"/>
<material name="deep" dark="#02080b" base="#0d2229" light="#2b5560" grain="0.4" size="6" shine="0.2"/>
```

![The same, with grain and worn edges](images/super-themes/step-2.png)

Put these at the top, right after `<supertheme …>`, and take the old slate out.

**The light** comes from one side for the whole theme, so everything belongs together. `from` is its direction: `-90` is straight from above, `-135` from the top left, `-45` from the top right. `height` is how steeply it falls: `20` gives long, dramatic relief, `70` a soft one.

**A material** can say:

| | What it does | Try |
|---|---|---|
| `dark` `base` `light` | Its colour in the shade, as it is, and in the light | Far apart: metal. Close together: cloth or clay |
| `grain` | How rough it is | `0` polished, `0.3` cast iron, `1` rock |
| `size` | How large the bumps of that grain are | `2` sand, `10` boulders |
| `streak` | Stretches the grain sideways | `8` and more: wood, brushed steel |
| `shine` | How strong the highlights are | `0.2` stone, `1` metal, `1.5` gems |
| `gloss` | How small and sharp they are | `10` satin, `60` glass |
| `wear` | Bright, rubbed edges | `0.6` for something old |
| `patina` `patina-amount` | A second colour in patches | Green on brass, rust on iron |

It can also be laid of [bricks or planks](#bricks-planks-and-other-patterns), or be lit [as in a comic](#comics-and-old-games).

## Step 3: a slot with depth
Now the slot gets a brass frame, and the icon sits inside it. What comes **after** `<icon/>` lies over the icon.

```xml
<slot for="*" bleed="40">
  <plate w="w" h="h" round="20" material="slate" bevel="6" shadow="5"/>
  <fill x="8" y="8" w="w-16" h="h-16" round="14" fill="#123039 #050d11"/>
  <fill x="8" y="8" w="w-16" h="h-16" round="14" inner="10" fill="#000000" opacity="0.8"/>
  <icon inset="17"/>
  <plate x="6" y="6" w="w-12" h="h-12" round="15" hole="3" material="brass" bevel="1.8" shadow="2"/>
</slot>
```

![Slots with a brass frame round a dark hollow](images/super-themes/step-3.png)

- **`w-16`** is "as wide as the slot, less 16". Slots for wider widgets grow, and what is in them grows along.
- **`<fill>`** is flat colour, without light. Two colours run from top to bottom.
- **`inner="10"`** turns a fill into a shadow that falls *into* the shape. That makes it look hollow.
- **`hole="3"`** cuts the middle out and leaves a frame, 3 wide.
- **`shadow="5"`** lets the piece throw a shadow on what is under it.
- **`bleed="40"`** is how far outside its slot something may be drawn. If a glow or shadow looks cut off, make this larger.

## Step 4: show what is going on
Layers inside a `<state>` are only there while something is so. They fade in and out by themselves.

Add these to the end of the slot, before `</slot>`:

```xml
<state when="running">
  <plate cx="w/2" cy="h-3" r="6" material="pearl" bevel="5" shadow="3"/>
  <glow cx="w/2" cy="h-3" r="18" colour="glow" opacity="0.7"/>
</state>
<state when="focused">
  <glow x="6" y="6" w="w-12" h="h-12" round="15" hole="4" blur="5" colour="glow" opacity="0.9" animate="pulse" seconds="3"/>
</state>
<state when="hover">
  <glow cx="w/2" cy="h/2" r="58" colour="foam" opacity="0.35"/>
  <sheen x="8" y="8" w="w-16" h="h-16" opacity="0.5" seconds="0.8"/>
</state>
<state when="urgent">
  <glow w="w" h="h" round="20" hole="8" blur="9" colour="#ff6a3c" animate="pulse" seconds="1"/>
</state>
```

![An open app with a pearl under it, and the one in use lit up](images/super-themes/step-4.png)

A `<glow>` is light. With `animate="pulse"` it breathes, with `animate="flicker"` it burns like a candle, and `seconds` says how long one breath takes. A `<sheen>` is a gleam that runs across once.

## Step 5: the clock and separators
A slot can be for one thing only. One for `clock` is used for the digital clock, and `*` for all the rest.

```xml
<slot for="clock" width="210" bleed="40">
  <plate w="w" h="h" round="20" material="slate" bevel="6" shadow="5"/>
  <fill x="8" y="8" w="w-16" h="h-16" round="14" fill="#123039 #050d11"/>
  <text field="time" x="12" y="12" w="w-24" h="42" size="44" weight="600" fill="#ffffff #7fe0d0" align="middle" shadow="3"/>
  <text field="date" x="12" y="58" w="w-24" h="27" size="23" weight="600" colour="#c8fff2" align="middle" spacing="1" shadow="2"/>
  <plate x="6" y="6" w="w-12" h="h-12" round="15" hole="3" material="brass" bevel="1.8" shadow="2"/>
</slot>

<separator width="22" bleed="20">
  <repeat count="4" y-step="24">
    <plate cx="w/2" cy="14" r="4.5" material="pearl" bevel="4" shadow="3"/>
  </repeat>
</separator>
```

![A wide clock slot, and four pearls as a separator](images/super-themes/step-5.png)

Separators that users [add themselves](guide.md#adding-separators) look the same. To give those a look of their own, make a second one with `<separator for="own">`.

There is no `<icon/>` in the clock's slot, so the theme writes the time itself. With an `<icon/>` in it, the clock you chose in the settings would be there. Texts get smaller by themselves if they don't fit.

## Step 6: meters as orbs
An orb shows a meter as liquid in a glass ball. The liquid flows, bubbles and sloshes when the level changes.

```xml
<define name="ring">
  <fill cx="50" cy="50" r="40" fill="#02090c"/>
</define>
<define name="rim">
  <plate cx="50" cy="50" r="50" inner-r="38" material="brass" bevel="6" shadow="6"/>
  <plate cx="50" cy="50" r="45.5" inner-r="42.5" material="deep" bevel="1.4" carve="yes"/>
</define>

<orb for="*" place="row" size="100" bleed="40" shows="used">
  <use part="ring"/>
  <liquid cx="50" cy="50" r="38" deep="#04282a" colour="#12a08c" bright="#a8ffe8" veins="0.5" bubbles="0.6"/>
  <use part="rim"/>
  <text field="name" x="14" y="37" w="72" h="26" size="24" weight="700" colour="#ffffff" align="middle" shadow="4"/>
</orb>

<orb for="cpu" layout="dock" place="left" size="230" overlap="24" bleed="70" shows="free">
  <group scale="2.3">
    <use part="ring"/>
    <liquid cx="50" cy="50" r="38" deep="#3a0c02" colour="#e0561c" bright="#ffd08a" veins="0.5" bubbles="0.7"/>
    <use part="rim"/>
    <state when="hover">
      <text field="value" x="18" y="31" w="64" h="24" size="22" weight="700" colour="#ffffff" align="middle" shadow="4"/>
      <text field="name" x="18" y="55" w="64" h="13" size="11" weight="600" colour="#c8fff2" align="middle" shadow="3"/>
    </state>
    <state when="low">
      <glow cx="50" cy="50" r="50" inner-r="38" blur="5" colour="#ff3a1a" opacity="0.7" animate="pulse" seconds="1.2"/>
    </state>
  </group>
</orb>

<orb for="memory" layout="dock" place="right" size="230" overlap="24" bleed="70" shows="free">
  <group scale="2.3">
    <use part="ring"/>
    <liquid cx="50" cy="50" r="38" deep="#03103a" colour="#1f6ad8" bright="#a0e8ff" veins="0.7" bubbles="0.4" speed="0.8"/>
    <use part="rim"/>
    <state when="hover">
      <text field="value" x="18" y="31" w="64" h="24" size="22" weight="700" colour="#ffffff" align="middle" shadow="4"/>
      <text field="name" x="18" y="55" w="64" h="13" size="11" weight="600" colour="#c8fff2" align="middle" shadow="3"/>
    </state>
  </group>
</orb>
```

![Two large orbs at the ends of the dock, and small ones among the slots](images/super-themes/step-6.png)

- **`for`** says which meter: `cpu`, `memory`, `disk`, `gpu`, `network`, or `*` for those without an orb of their own.
- **`place`** is `row` for a small one among the slots, or `left` or `right` for a large one at an end of the dock. Each end holds one.
- **`shows="free"`** is a bottle that empties: full means there is plenty left. **`shows="used"`** fills up as the computer gets busy.
- **`overlap`** is how far a large orb stands in front of the bar.
- **`layout="dock"`** means: only on a dock. For a taskbar we make something better in step 10.
- **`<define>`** makes a part, and **`<use part="…"/>`** puts it somewhere. The ring is described once and used three times.
- **`<group scale="2.3">`** makes everything in it 2.3 times as large. That is how the small ring fits the large orb.
- **`deep`**, **`colour`** and **`bright`** are the liquid's colours in the dark, as it is, and in the veins of light in it.

## Step 7: the widgets
Your theme can dress every widget too: the weather, the bell, the trash, your notes and all the others. People who use your theme don't have to do anything for it. Their widgets wear your looks **by themselves**, as soon as they choose your theme.

**One line does them all.** Dockster has a sign for each widget, and makes them of your materials:

```xml
<widgets material="pearl" accent="brass">
  <widget for="notes">
    <plate d="M 14 14 H 86 V 62 L 62 86 H 14 Z" material="pearl" bevel="6" shadow="5"/>
    <plate d="M 62 86 V 62 H 86 Z" material="brass" bevel="4" shadow="3"/>
    <plate d="M 28 34 C 36 26 42 42 50 34 C 58 26 64 42 72 34 M 28 52 C 36 44 42 60 50 52" stroke="4" ends="round" material="brass" bevel="2"/>
  </widget>
  <widget for="trash">
    <state when="items"><plate cx="50" cy="26" r="12" material="pearl" bevel="10" shadow="4"/></state>
    <state when="full">
      <repeat count="3" x-step="18"><plate cx="32" cy="24" r="12" material="pearl" bevel="10" shadow="4"/></repeat>
      <glow cx="50" cy="24" r="46" colour="#ff6a3c" opacity="0.7" animate="pulse" seconds="1.6"/>
    </state>
    <plate d="M 14 34 H 86 C 86 70 72 90 50 90 C 28 90 14 70 14 34 Z" material="brass" bevel="9" shadow="5"/>
  </widget>
</widgets>

<slot for="widget" bleed="40">
  <plate w="w" h="h" round="20" material="slate" bevel="6" shadow="5"/>
  <fill x="8" y="8" w="w-16" h="h-16" round="14" fill="#123039 #050d11"/>
  <symbol inset="19"/>
  <plate x="6" y="6" w="w-12" h="h-12" round="15" hole="3" material="brass" bevel="1.8" shadow="2"/>
  <state when="hover"><glow cx="w/2" cy="h/2" r="58" colour="foam" opacity="0.35"/></state>
</slot>
```

![Every widget as a sign of mother-of-pearl and brass](images/super-themes/step-7.png)

- **`<widgets material="pearl" accent="brass">`** is all you need for a complete set. `material` is what the signs are made of, `accent` is for their details.
- **`<widget for="…">`** draws one yourself, on a square of 100 by 100. The others stay Dockster's. Leave `material` out of `<widgets>`, and only those you draw have a look in your theme. The rest keep the one they had.
- **`<symbol/>`** in the slot is where a widget's picture goes, just as `<icon/>` is for an app's. Some signs are always Dockster's own, such as the arrow of the fly-out. `colour` in the slot for widgets says what colour those have, in all slots: `<symbol inset="19" colour="#3d5a34"/>`. App icons of a single colour take it too. All of these are white if you leave it out, so choose a dark one for pale slots.
- Widgets have **states and texts** of their own. This trash fills with pearls. [What each widget can show](#what-each-widget-can-show) lists them all.

> **Good to know:** People can still choose. In the settings, each widget's look has a page called **Super themes**. There they can pick your look for one widget only, even without the rest of your theme, or keep an ordinary look inside it.
>
> ![The Super themes page among a widget's looks](images/settings-choose-super-theme.png)

## Step 8: fly-outs and menus
![The calendar in Dockster's four super themes](images/super-themes/fly-outs.png)

What opens from the dock can match as well: the start menu, the calendar, the weather, menus and window previews. It takes one `<panel>`.

```xml
<panel colour="#0b1a20" opacity="0.92" ink="foam" accent="glow" accent-ink="#04181a" button="#17333c" round="20" frame="40" padding="22" bleed="24">
  <plate x="-5" y="-5" w="w+10" h="h+10" round="25" hole="11" material="slate" bevel="5" shadow="9"/>
  <plate x="3" y="3" w="w-6" h="h-6" round="18" hole="3" material="brass" bevel="1.5" shadow="2"/>
  <mirror at="w/2"><mirror at="h/2" way="down">
    <plate cx="7" cy="7" r="8" material="pearl" bevel="7" shadow="4"/>
  </mirror></mirror>
</panel>

<crest width="110" height="46" rise="30" bleed="30">
  <repeat count="7" turn="24" cx="55" cy="38">
    <group x="55" y="38" turn="-72"><plate d="M -3 0 C -10 -14 -7 -28 0 -34 C 7 -28 10 -14 3 0 Z" material="brass" bevel="4" shadow="3"/></group>
  </repeat>
  <plate cx="55" cy="36" r="9" material="pearl" bevel="8" shadow="4"/>
</crest>
```

![The calendar in a frame of slate and brass, with a shell on top](images/super-themes/step-8.png)

**The colours** are for what is in it:

| | What it colours |
|---|---|
| `colour` `opacity` | The background. Below `1` you can see through it, and with the extension Blur my Shell what is behind it [is blurred](#glass-with-blur-my-shell) |
| `ink` | Text and icons |
| `accent` | Titles, switches, lines and what is chosen |
| `accent-ink` | Text on something in the accent colour. Make sure it can be read |
| `button` | Buttons and text fields |
| `edges` | `no` takes away the thin lines round buttons, names and GNOME's menus. What the keyboard is on still gets a ring |
| `font` | The font of titles, such as `font="Cinzel, Serif"` |

**The frame** is what you draw in it. Fly-outs come in all sizes, so Dockster keeps the four corners as they are and makes the sides longer:

- **`frame="40"`** is how large the corners are. Everything special, such as the pearls, has to be within 40 of a corner. The sides in between should look the same all along.
- **`padding`** keeps the text away from your frame. Make it a little more than the frame is thick.
- **`<crest>`** is an ornament in the middle of the top edge. `rise` is how far it stands out above it. It isn't there on narrow menus.
- One unit here is one pixel on an ordinary screen, as fly-outs don't grow along with the dock's icons.
- It can't have states, texts, icons or liquid in it.

### Entries of the start menu
What you point at in the start menu lights up in your `accent` colour. With an `<entry>` you draw that yourself:

```xml
<entry bleed="14">
  <state when="chosen"><fill x="1" y="1" w="w-2" h="h-2" round="9" fill="#2c5cae #1f6f7c" opacity="0.6"/></state>
  <state when="hover">
    <fill x="1" y="1" w="w-2" h="h-2" round="9" fill="#4f7fd0 #5a3fa8" opacity="0.6"/>
    <glow x="14" y="h-2" w="w-28" h="2" blur="5" colour="#4dffc3" animate="pulse" seconds="4"/>
    <sheen x="1" y="1" w="w-2" h="h-2" opacity="0.4" seconds="0.8"/>
  </state>
</entry>
```

![The start menu in Azure Vista, Skyline Seven and Sea Glass](images/super-themes/entries.png)

- **It lies behind apps, categories, folders and files.** Those aren't all as large: use `w` and `h` for all sizes.
- **`hover`** is for what you point at, and **`chosen`** for the category you see. An entry can be both.
- **The text stays in your `ink`**, so draw something that it can be read on.
- It can have shaders and everything else that moves, but no texts or icons.

**The frame can move.** Fly-outs and menus take most of what [makes things move](#make-things-move): `<glow>` and `<group>` with `animate`, pictures with `frames`, `<sparks/>` and [shaders](#shaders). This gives the panel above light from the water's surface, bubbles, and pearls that glow:

```xml
<panel colour="#0b1a20" ink="foam" accent="glow" round="20" frame="40" padding="22" bleed="24">
  <shader x="6" y="6" w="w-12" h="h-12" round="16" colour="glow" opacity="0.3" speed="0.5">
    float rays = noise(vec2(p.x * 0.03 + uv.y * 2.0 + time * 0.25, time * 0.2));
    result = vec4(colour, smoothstep(0.4, 0.9, rays) * (1.0 - uv.y));
  </shader>
  <sparks x="16" y="h-8" w="w-32" rise="90" count="8" colour="foam" seconds="7"/>
  <plate x="-5" y="-5" w="w+10" h="h+10" round="25" hole="11" material="slate" bevel="5" shadow="9"/>
  <group animate="pulse" seconds="4"><mirror at="w/2"><mirror at="h/2" way="down">
    <glow cx="7" cy="7" r="22" colour="glow"/>
  </mirror></mirror></group>
</panel>
```

![Light from above and bubbles in a fly-out](images/super-themes/moving-panel.png)

- **Something small** keeps its size, and stays by the corner or the side where you drew it. For a leaf in each upper corner, draw one and use `<mirror>`.
- **Something that goes from one side to the other**, such as a shader or a row of sparks, gets as long as the panel. Use `w` and `h` for its size.
- On a menu that is too small for it, a piece isn't there, so it never covers the text.
- There can be 24 things that move on a panel. Four corners with a leaf each are four.
- It all lies **behind** the text. Keep shaders faint, with an `opacity` of `0.3` or so, and try them with a full calendar.
- A `<crest>` can have anything in it that moves: a lantern that swings, a jewel that glows.

## Step 9: ornaments, without the work
Rich themes look like a lot of drawing. They are mostly a few small shapes, turned and repeated.

```xml
<dock height="124" slots-at="12" padding="16" gap="8" bleed="60">
  <plate w="w" h="h" round="24" material="slate" bevel="7" shadow="10"/>
  <plate x="5" y="5" w="w-10" h="h-10" round="20" hole="3" material="brass" bevel="1.8" shadow="2"/>

  <!-- A pearl every 60, from end to end -->
  <repeat every="60" from="40" to="w-40">
    <plate cx="0" cy="6.5" r="4" material="pearl" bevel="3.5" shadow="2"/>
  </repeat>

  <!-- A shell in the middle: one feather, turned nine times, and a pearl -->
  <repeat count="9" turn="18" cx="w/2" cy="8">
    <group x="w/2" y="8" turn="-72">
      <plate d="M -3 0 C -10 -22 -8 -36 0 -42 C 8 -36 10 -22 3 0 Z" material="brass" bevel="5" shadow="4"/>
    </group>
  </repeat>
  <plate cx="w/2" cy="4" r="12" material="pearl" bevel="11" shadow="5"/>
  <glow cx="w/2" cy="-8" r="60" colour="glow" opacity="0.4" animate="pulse" seconds="5"/>
</dock>
```

![A row of pearls along the bar, and a brass shell in the middle](images/super-themes/step-9.png)

| | What it does |
|---|---|
| `<repeat every="60" from="40" to="w-40">` | The same again every 60 along the bar. On a longer dock there are more |
| `<repeat count="9" turn="18" cx="…" cy="…">` | Nine times, each turned 18 degrees further round that point |
| `<mirror at="w/2">` | The same again on the other side of the middle. Add `way="down"` to mirror top and bottom |
| `<group x="…" y="…" turn="…" scale="…">` | Moves, turns and resizes everything in it |

**The shell's feather is a path**: the line in `d="…"`. `M` puts the pen down, `L` draws a straight line, `C` a curve, and `Z` closes the shape. You don't have to write these by hand. Draw the shape in a free program such as Inkscape, save it as SVG, open that file in your text editor and copy what is in `d="…"`.

## Step 10: corners for a taskbar
As a taskbar, the bar goes from edge to edge, and its ends are the corners of the screen. A `<corner>` can be any shape, as high as you like.

```xml
<define name="cliff">
  <plate d="M -30 260 L -30 0 C 40 -14 120 -6 168 34 C 206 66 214 118 262 126 L 262 260 Z" material="slate" bevel="12" shadow="14"/>
  <plate d="M -30 12 C 40 -2 112 6 158 44 C 194 76 204 130 262 138" stroke="4" material="brass" bevel="2" shadow="3"/>
  <plate cx="112" cy="136" r="96" inner-r="84" material="brass" bevel="6" shadow="6"/>
  <repeat count="16" turn="22.5" cx="112" cy="136">
    <plate cx="112" cy="46" r="4" material="pearl" bevel="3.5" shadow="2"/>
  </repeat>
  <fill cx="112" cy="136" r="85" fill="#02090c"/>
  <state when="empty">
    <plate cx="112" cy="136" r="84" material="deep" bevel="30"/>
  </state>
</define>

<corner side="left" layout="taskbar" width="250" height="250" overlap="6" bleed="60">
  <use part="cliff"/>
</corner>
<corner side="right" layout="taskbar" width="250" height="250" overlap="6" bleed="60">
  <group flip="w/2"><use part="cliff"/></group>
</corner>

<orb for="cpu" layout="taskbar" place="left" width="250" height="250" overlap="6" bleed="60" shows="free">
  <liquid cx="112" cy="136" r="84" deep="#3a0c02" colour="#e0561c" bright="#ffd08a" veins="0.5" bubbles="0.7"/>
  <state when="hover">
    <text field="value" x="42" y="112" w="140" h="44" size="38" weight="700" colour="#ffffff" align="middle" shadow="6"/>
  </state>
</orb>
<orb for="memory" layout="taskbar" place="right" width="250" height="250" overlap="6" bleed="60" shows="free">
  <liquid cx="138" cy="136" r="84" deep="#03103a" colour="#1f6ad8" bright="#a0e8ff" veins="0.7" bubbles="0.4" speed="0.8"/>
  <state when="hover">
    <text field="value" x="68" y="112" w="140" h="44" size="38" weight="700" colour="#ffffff" align="middle" shadow="6"/>
  </state>
</orb>
```

![Cliffs of slate in both corners of the screen, with an orb set into each](images/super-themes/step-10.png)

- The **corner is under the orb**, and both have the same size, so the glass fits the hollow exactly.
- The right one is the left one, turned over: **`<group flip="w/2">`**. Only the liquid is placed by hand: 250 − 112 = 138.
- **`when="empty"`** is for a corner without a meter, for people who don't have that widget on. Here a round stone closes the hole.
- Shapes may reach over the edge of the screen. Here they start at `-30`, so there is never a gap.
- A theme needs no corners. Leave them out, and the bar simply goes from edge to edge.

**That's a complete theme.** It comes with Dockster as *Lagoon*, so you can compare yours with it, or copy it and carry on from there.

---

## Your own pictures
You can draw in the program you like best (Inkscape, Krita, GIMP, Photoshop, or on paper with a scanner) and use that in your theme. The theme *Moon Garden* is made this way: everything you see on it is a picture.

![Moon Garden, a theme made of pictures](images/super-themes/pictures.png)

**Copy and Edit** makes a folder for your theme with `theme.xml` in it. Put your pictures in that folder too, or in folders inside it:

```
my-moongarden
├── theme.xml
└── pictures
    ├── bar.svg
    └── tile.png
```

Then show one with `<image/>`:

```xml
<slot for="*">
  <image file="pictures/tile.png"/>
  <icon inset="17"/>
  <state when="hover"><image file="pictures/tile-light.png"/></state>
</slot>
```

It can go wherever a plate can: on the bar, in slots, orbs, corners, separators, widgets, fly-outs and the radial dock. Save a picture again in your drawing program, and the dock changes with it.

**Which kind of file?** SVG is sharp at every size, so it's the best choice for drawings. PNG and WebP are good for painted art, and can be see-through. JPG can't. Make painted pictures about three times as large as their units: 300 × 300 px for a slot of 100. They're then sharp on large screens too. One picture may be 8192 px long and 32 MB at most.

### How it fills its place
Say where it goes with `x`, `y`, `w` and `h`, or `cx`, `cy` and `r`. Without them it fills the whole thing. `fit` says how:

| `fit` | What happens |
|---|---|
| `stretch` | It fills the place, even if that changes its shape. This is what you get if you don't say |
| `inside` | All of it shows, and it keeps its shape |
| `cover` | It fills the place and keeps its shape. What sticks out is cut off |
| `tile` | It's repeated, like wallpaper. `scale` says how many units one of its pixels is |
| `frame` | Its corners stay as they are, and only what is between them gets longer |

A bar is longer with every app you pin, so its picture needs `fit="frame"`. `slice` says how much of the picture belongs to the corners, in pixels of the file: one number for all sides, two for *top and bottom* and *left and right*, or four for *top, right, bottom, left*.

```xml
<image file="pictures/bar.svg" fit="frame" slice="50 60" scale="1"/>
```

With `round="20"`, `cx` and `r`, or a path in `d`, the picture is cut out in that [shape](#shapes).

### Pictures that show how full something is
Draw an empty glass and a full one. Put the full one on top, with `field="level"`: in an orb, only as much of it shows as your computer is busy.

```xml
<orb for="*" size="100">
  <image file="pictures/moon-dark.svg"/>
  <image file="pictures/moon-light.svg" field="level" from="bottom"/>
</orb>
```

`from` is the side it fills from: `bottom`, `top`, `left` or `right`. With `field="battery"` it shows your battery, anywhere.

### Moving pictures
Draw all frames side by side in one file, each as wide as the others. `frames` says how many there are, and `seconds` how long once through takes.

```xml
<image file="pictures/firefly.svg" w="40" h="40" frames="6" seconds="0.9"/>
```

## Parts with settings
> **New in Dockster 1.8.9**, as are the next three chapters. If you share a theme that uses them, say so: older versions can't read it.

A part can have settings, so you draw something once and use it in many ways. Give the `<define>` any names you like, each with what it is unless you say otherwise. In the part, `{petals}` stands for that setting.

```xml
<define name="flower" petals="#f0402c" tall="30">
  <fill x="-2" y="0-{tall}" w="4" h="{tall}" fill="#2c6a1c"/>
  <repeat count="5" turn="72" cx="0" cy="0-{tall}">
    <fill cx="0" cy="-7-{tall}" r="6" fill="{petals}" outline="1.5"/>
  </repeat>
  <fill cx="0" cy="0-{tall}" r="5" fill="#ffd84a" outline="1.5"/>
</define>

<slot for="*">
  <use part="flower" x="30" y="90"/>
  <use part="flower" x="65" y="90" petals="#c060ff" tall="50" scale="1.3" turn="8"/>
</slot>
```

- A setting can be anything that goes in quotes: a colour, a size, a material, a picture, a word. It works between `<text>` and `</text>` and in a `<shader>`, too.
- `x`, `y`, `turn`, `scale` and `flip` on a `<use/>` put the part somewhere, as a `<group>` would.
- Parts can hand settings on to parts in them: `<use part="leaf" colour="{petals}"/>`.
- Settings can't be called `w`, `h`, `l`, `r` or `m`, as those are sizes, nor `name`, `part`, `layout` or one of the five words above.

## No two alike
In nature, nothing is the same twice. A `<repeat>` can make each copy a little different:

```xml
<slot for="*" width="760" height="150">
  <plate y="120" w="w" h="30" material="slate" bevel="3"/>
  <repeat every="55" from="30" to="w-20" vary-x="14" vary-scale="0.35" vary-turn="14" take="any" seed="3">
    <use part="flower" y="122"/>
    <use part="flower" y="122" petals="#ffd84a" tall="44"/>
    <use part="flower" y="122" petals="#f4f4ff" tall="20"/>
  </repeat>
</slot>
```

![A meadow with flowers in three colours: each stands, leans and is as large as it likes](images/super-themes/variation.png)

| | What it does |
|---|---|
| `vary-x` `vary-y` | Moves each copy by up to so many units |
| `vary-turn` | Turns each by up to so many degrees |
| `vary-scale` | `0.3`: each is up to 30 % larger or smaller |
| `chance` | `0.7`: about seven of ten are there, the others are left out |
| `take="turns"` | Each copy gets one of the things in it, by turns: brick, brick, gold, brick, brick, gold |
| `take="any"` | The same, but whichever comes |
| `seed` | Don't like how it fell? Another number shuffles it |

It is only shuffled once: your meadow looks the same every day. And each copy is turned and resized where the first thing in it stands, so flowers stay on the ground.

## Bricks, planks and other patterns
A material can be laid of pieces, with joints between them. Dockster makes each one catch the light, gives each its own grain and makes some a little darker than others.

```xml
<material name="brick" dark="#401408" base="#a04428" light="#e8a080" grain="0.6" size="2" shine="0.1"
  pattern="bricks" joint-colour="#b8a890"/>
<material name="floor" dark="#2a1408" base="#8a5a30" light="#e0b888" grain="0.5" streak="12" shine="0.2"
  pattern="planks"/>
<material name="mermaid" dark="#04302c" base="#138a70" light="#b0ffd8" shine="0.9" pattern="scales"/>
```

![Bricks, planks, tiles, squares, scales, weave, hexagons and cobbles](images/super-themes/patterns.png)

| | What it does | If you don't say |
|---|---|---|
| `pattern` | `bricks`, `planks`, `tiles`, `squares`, `scales`, `weave`, `hexagons` or `cobbles`, as in the picture | None |
| `pattern-size` | How wide and high a piece is: `"32 16"`, or one number for both | What suits the pattern |
| `joint` | How wide the joints are. `0`: none | What suits the pattern |
| `joint-depth` | How deep they are. `0` is flat, `2` very deep | `1` |
| `joint-colour` | What is in them | As `dark` |
| `vary` | How much lighter or darker one piece is than another, from `0` to `1` | `0.12` |
| `turn` | Turns the pattern and the grain, in degrees. `90`: planks that stand | `0` |

## Comics and old games
Light usually runs smoothly from bright to dark. For a comic, or a game from long ago, let it go in steps, and draw a line round everything:

```xml
<material name="toon" dark="#5a0808" base="#d83020" light="#ffb090" shine="0.8" gloss="20" shades="4"/>
<material name="arcade" dark="#5a0808" base="#d83020" light="#ffb090" shine="0.8" gloss="20" shades="4" pixels="4"/>

<slot for="*">
  <plate x="6" y="6" w="w-12" h="h-12" round="16" material="arcade" bevel="14" outline="4"/>
  <icon inset="24"/>
</slot>
```

![The same button and ball with smooth light, in steps with an outline, and in large squares](images/super-themes/shades.png)

- **`shades`** on a material: how many there are between dark and light, from `2` to `16`.
- **`pixels`** on a material or a `<fill/>`: it's drawn in squares, so many units large.
- **`outline`** on a `<plate/>`, `<fill/>` or `<text>`: a line round it, so many units wide. `outline-colour` is black if you don't say.
- **For the whole theme at once**, put `shades` and `pixels` on `<light/>`. Then Dockster's own signs have them too. A material with `shades="0"` or `pixels="0"` stays smooth.

## Make things move
Anything can move. Put it in a `<group>` and say how with `animate`:

```xml
<group cx="50" cy="50" animate="turn" seconds="60">
  <image file="pictures/wreath.svg"/>
</group>
```

| `animate` | What it does | `amount` |
|---|---|---|
| `turn` | Turns round and round. With `way="back"` the other way | |
| `sway` | Swings like a sign in the wind | How many degrees (6) |
| `float` | Goes up and down | How many units (4) |
| `slide` | Goes left and right | How many units (4) |
| `breathe` | Grows and shrinks a little | How much (0.05) |
| `pulse` | Gets brighter and darker | |
| `flicker` | The same, but like a candle | |
| `blink` | Is there, and isn't | |

- `seconds` is how long once through takes, and `delay` lets one start later than another.
- `cx` and `cy` are what it turns round, swings from or grows out of. For a lamp that hangs, that's its top: `cy="0"`.
- Groups in groups work too: a moon that floats, with a ring that turns.
- `<image/>`, `<glow/>` and `<shader>` take `animate` themselves, without a group.
- To have something move only now and then, put it in a `<state>`: `<state when="urgent">…</state>`.

## Shaders
For northern lights, fire, water or mist, you can write a few lines for the graphics card. This one is optional: skip it if you've never programmed.

```xml
<shader x="8" y="8" w="w-16" h="h-16" round="20" colour="#6fd0ae #5a7cff" opacity="0.6">
  float wave = clouds(vec2(p.x * 0.006 + time * 0.05, time * 0.08));
  float band = 1.0 - smoothstep(0.0, 0.5, abs(uv.y - 0.2 - wave * 0.6));
  result = vec4(mix(colour, colour2, uv.y), band);
</shader>
```

The lines are worked out for every point of the box, many times a second. You put the colour of the point in `result`: red, green, blue, and how solid it is, each from 0 to 1. The language is GLSL.

| You can use | What it is |
|---|---|
| `uv` | Where the point is: from 0 to 1, from the left and from the top |
| `p` | The same in units, from the middle |
| `size` | How large the box is, in units |
| `time` | Seconds that go by. `speed="0.5"` makes it half as fast |
| `level` | In an orb, with `field="level"`: how full it is, 0 to 1. With `field="battery"`, your battery |
| `colour` `colour2` `colour3` | Up to three colours from `colour="…"` |
| `picture(uv)` | The colour of your own picture there, with `file="…"`. Ask for a point beside it, and the picture bends |
| `noise(v)` `clouds(v)` `random(v)` | Soft bumps, clouds, and pure chance, from 0 to 1, for a `vec2` |
| `turned(v, 45.0)` | A `vec2`, turned by that many degrees |

This makes a picture ripple like water:

```xml
<shader file="pictures/pond.png">
  result = picture(uv + vec2(0.01 * sin(uv.y * 30.0 + time * 2.0), 0.0));
</shader>
```

- GLSL wants a point in every number: `2.0`, not `2`.
- In XML, `<` starts something new. Write `&lt;` for *less than*, or put your lines between `<![CDATA[` and `]]>`.
- Loops and functions of your own aren't allowed. So no theme you get from someone else can make your computer hang.
- One thing can have 8 shaders at most, each with 4000 characters.
- `noise` and `clouds` are hard work for a weak graphics card. A shader can have 48 times `noise` or 12 times `clouds`. Two or three are plenty.

## The radial dock
With your theme on, the [radial dock](guide.md#the-radial-dock) wears it too. Everything in it stands in your slots, and meters are your small orbs. If that's all you do, its disc has the colours of your `<panel>`. Or make it a wheel of your own:

![The radial dock in Gravelight and in Moon Garden](images/super-themes/radial.png)

```xml
<radial gap="10" rim="40" bleed="40">
  <image file="pictures/wheel.svg"/>
</radial>
<arrow bleed="20">
  <image file="pictures/arrow.svg"/>
  <state when="hover"><glow cx="50" cy="50" r="52" colour="#ffeeb0"/></state>
</arrow>
```

- `<radial>` is square, and as large as it needs to be for what's in it. So use `w` for its size, and `w/2` for its middle.
- `m` is how far from the middle the slots stand. A ring that runs under them is `<plate cx="w/2" cy="w/2" r="m+60" inner-r="m-60" …/>`.
- `gap` is the room between two slots, and `rim` the room from them to the edge.
- `<arrow>` is the button to the next page, pointing right. The one on the left is its mirror image.

## The top bar and the rest of GNOME
Your theme goes further than the dock. With **Theme the whole desktop** on, GNOME's own menus, notifications, dialogs and overview wear it too. If *Blur my Shell* puts the wallpaper behind the overview, the colour of your `<panel>` goes over it like tinted glass, so that the names of apps can always be read.

![The calendar of GNOME and its top bar in four super themes](images/super-themes/desktop.png)

**The menus need nothing from you.** They take the colours and the frame of your [`<panel>`](#step-8-fly-outs-and-menus). Red and other colours that warn stay as they are, so a button that deletes something still looks like one.

**The top bar** is yours to draw, with a `<topbar>`. Without one, it only gets your colours. Here a unit is one pixel, as on a panel, and `w` is as wide as the screen:

```xml
<topbar height="34" ink="#d8fff4" bleed="40">
  <plate x="-20" y="-14" w="w+40" h="48" material="slate" bevel="5" shadow="8"/>
  <plate x="-20" y="28" w="w+40" h="2" material="brass" bevel="1" shadow="2"/>
  <state when="raised"><plate cx="w/2" cy="31" r="7" material="pearl" bevel="6" shadow="3"/></state>
</topbar>
<topbutton for="*" bleed="14">
  <state when="hover"><glow x="6" y="5" w="w-12" h="18" round="9" blur="6" colour="#38e0c8" opacity="0.35"/></state>
  <state when="open"><plate x="4" y="3" w="w-8" h="22" round="11" hole="1.4" material="brass" bevel="0.7"/></state>
</topbutton>
```

- **Keep the middle of the bar calm.** The clock and the buttons lie on top of it, in the colour you say with `ink`.
- **What hangs down goes into `<state when="raised">`.** It's over the windows, so it makes room as soon as one is there. `<state when="lowered">` is what shows instead.
- **A `<topbutton>` is what lies behind a button.** `for` can be `clock`, `activities`, `system` (the system menu), `other` or `*`. Its states are `hover` and `open`.
- Everything that [moves on a panel](#make-things-move) can move here, and a `<bar field="battery"/>` shows how full the battery is.

Nothing of GNOME's is changed for good. Switch it off, or turn Dockster off, and GNOME looks as it always did. If you use a theme for GNOME Shell of your own, that comes back.

## The windows of apps
Apps can have your theme's colours as well: their windows, title bars, sidebars and buttons. That is off until you want it. Under **Theme the whole desktop**, turn on **Apps**.

Apps read their colours as they start. So when the colours change, a message names the apps that are open, and **Reopen Them** closes and opens those for you. Save your work first. A small sign near the bottom of the screen shows how far it is and which apps are still to come, until it says **Your apps are ready**. One that is busy, such as Files while it copies, is left alone. With no such app open, there is no message. Dockster's own settings change at once, without starting again. So do the icons on Ubuntu's desktop and their menu, after a second or two.

![A window in the colours of four super themes](images/super-themes/apps.png)

**This needs nothing from you either**: the colours of your `<panel>` are used. To choose them yourself, add a `<windows>`:

```xml
<windows colour="#f3eee0" ink="#3a3a2c" accent="#5c8f4a" titlebar="#7a4a28" titlebar-ink="#fff4dc" sidebar="#e8dfc8"/>
```

| | |
|---|---|
| `colour`, `ink` | The window, and what is written on it |
| `accent`, `accent-ink` | Switches that are on, the main button and what is chosen, and what is written on those |
| `titlebar`, `titlebar-ink` | The bar at the top of a window |
| `sidebar`, `sidebar-ink` | The list beside the page that some apps have |
| `card` | Boxes and menus that lie on the window |

You can leave out any of them. Only colours go to apps, no artwork: their sizes and shapes stay as they are.

- **It can always be read.** If letters would hardly show on what is behind them, Dockster makes them lighter or darker.
- **Most apps made for GNOME follow**, such as Files, Settings and Text Editor. Older ones follow as far as they can. Web browsers, games and some others have a look of their own.
- **Apps from Flatpak** are kept apart from your files. To let them read the colours, turn on **Flatpak apps too**.
- **Your own style stays.** If you have already given apps a style of your own, Dockster doesn't touch it.

Turn it off, take the theme off or turn Dockster off, and apps look as they did once they have started again. To take the theme off everything at once, click **Use GNOME's Look** at the end of **Super themes**.

## Make room for windows
Tall corners and orbs look great on an empty desktop, but they'd cover part of a maximised window. So they shrink down into the bar while a window is maximised, or stands where they are, and rise again after it. On a taskbar, icons and widgets move out into the room that leaves, so more of them fit.

![A taskbar with its corners up, and the same one while a window is maximised](images/super-themes/room.png)

It works by itself in every theme. If you like, say how:

| | |
|---|---|
| `when="lowered"` on a `<corner>` or `<orb>` of its own | [What stands there then](#artwork-for-a-lowered-corner) |
| `lowered="110"` on a `<corner>` or `<orb>` | If you don't draw one: how high it is once it has shrunk. Without it, as high as the bar |
| `lowered="no"` | It always stays up |
| `lower-seconds="0.6"` on `<dock>` | How long it takes |
| `<state when="lowered">` and `<state when="raised">` | Layers that only show then, on the bar, in corners and in large orbs |

### Artwork for a lowered corner
A tall corner that is only shrunk looks like what it is: a small copy of something large. It's much nicer if it becomes a part of the bar. For that, draw a second one, for while it's down. Give it **`when="lowered"`**, and make it as high as your bar:

```xml
<define name="pool">
  <plate cx="68" cy="62" r="54" inner-r="45" material="brass" bevel="5" shadow="6"/>
  <repeat count="12" turn="30" cx="68" cy="62">
    <plate cx="68" cy="12.5" r="3" material="pearl" bevel="2.6" shadow="2"/>
  </repeat>
  <fill cx="68" cy="62" r="46" fill="#02090c"/>
  <state when="empty">
    <plate cx="68" cy="62" r="45" material="deep" bevel="16"/>
  </state>
</define>

<corner side="left" when="lowered" layout="taskbar" width="140" height="124" overlap="0" bleed="30">
  <use part="pool"/>
</corner>
<corner side="right" when="lowered" layout="taskbar" width="140" height="124" overlap="0" bleed="30">
  <group flip="w/2"><use part="pool"/></group>
</corner>

<orb for="cpu" when="lowered" layout="taskbar" place="left" width="140" height="124" overlap="0" bleed="30" shows="free">
  <liquid cx="68" cy="62" r="45" deep="#3a0c02" colour="#e0561c" bright="#ffd08a" veins="0.5" bubbles="0.7"/>
</orb>
<orb for="memory" when="lowered" layout="taskbar" place="right" width="140" height="124" overlap="0" bleed="30" shows="free">
  <liquid cx="72" cy="62" r="45" deep="#03103a" colour="#1f6ad8" bright="#a0e8ff" veins="0.7" bubbles="0.4" speed="0.8"/>
</orb>
```

![The corner of Lagoon, up and lowered](images/super-themes/lowered.png)

The tall one now turns into this one on its way down. Three things make it blend in:

- **Leave out the block.** Draw only the orb and its ring. The bar runs on behind them, right to the edge of the screen.
- **Keep between the edges of the bar**, so its lines go past above and below. In Lagoon the bar is 124 high, and the ring 108.
- **Use the same materials** as the bar.

It works with pictures just as well: `<corner side="left" when="lowered" …><image file="pictures/corner-low.png"/></corner>`. If you make one for a meter's `<orb>`, make one for the `<corner>` under it too. Lagoon, Gravelight and Moon Garden all have them.

### Other layers for each
With the two states you can draw something else for each. Gravelight has a large gem in the middle of its bar, and a small flat one while there is a window:

```xml
<state when="raised"><image file="pictures/dragon.svg" x="w/2-60" y="-70" w="120" h="90"/></state>
<state when="lowered"><image file="pictures/scale.svg" x="w/2-15" y="2" w="30" h="16"/></state>
```

Anything else that stands up above your bar should be in `<state when="raised">` too, so it doesn't cover windows.

## Icons that grow, and a dock that stretches
Both work by themselves in every theme. You don't have to draw anything for them.

![A dock at rest, with an icon that has grown, and stretched under a maximised window](images/super-themes/zoom.png)

### Icons that grow
With **Zoom icons** turned on (**Animations** page), everything in a slot grows under the pointer, and its neighbours make room. So the bar has to get a little longer. Your drawing keeps its shape meanwhile:

- **Tall corners and orbs never change size.** On a dock they move outwards with the ends of the bar. On a taskbar they stay where they are.
- **The ends of the bar and its middle stay as you drew them.** Only what is between them is drawn out a little.
- **Corners and orbs that are down** for a window are as small as an icon, so they grow like one.

Is there a large ornament on your bar? Say how much of it has to keep its shape:

| | |
|---|---|
| `middle="240"` on `<dock>` | So many units in the middle of the bar are never drawn out. Make it as wide as your ornament |
| `ends="60"` on `<dock>` | The same at each end |

> **Tip:** All that is in a lowered `<corner>` or `<orb>` grows with it. Something that should stay, such as a bracket that joins the orb to the bar, belongs on the bar: put it in `<state when="lowered" layout="taskbar">` of your `<dock>`. Gravelight does that.

### A dock that stretches
With **Stretch when a window is maximised** turned on (**Dock and taskbar** page), a dock becomes a bar along the whole edge for as long as a window fills the screen. It then looks as your theme draws a **taskbar**, with the corners you made for that. So look at your theme as a taskbar too, even if you only use a dock.

## Glass, with Blur my Shell
A bar can be real glass: whatever is behind it shines through, out of focus. The blur comes from *Blur my Shell*, a separate extension. Your theme says that its bar is glass, and draws the glass itself.

![The docks of Azure Vista, Sea Glass and Skyline Seven over the same evening lights. Behind each dock, the lights are out of focus](images/super-themes/glass.png)

### To use a theme like that
1. Install the extension **Blur my Shell** and turn it on, for example in the app Extension Manager.
2. In **Dockster Settings…**, open **Colours and themes**. Leave **Blur my Shell** turned on, under **Dock colour** for the dock, and under **Colours of the start menu and fly-outs** for what opens from it. Both are on to begin with.
3. Choose the theme under **Super themes**.

How strong the blur is, you set in Blur my Shell: under **docks** for the bar, and under **popups** for fly-outs. Without that extension the theme works too. Its bar is then clear, and not blurred.

Of the themes that come with Dockster, **Azure Vista**, **Sea Glass** and **Skyline Seven** are glass. The others have solid bars, so nothing changes for them.

### To make one
**1. Say that the bar is glass**, with `glass` on your `<dock>`. The number is how round its corners are, in units. Make it the same as the `round` of the bar you draw, so that the blur ends where your bar does. As a taskbar it has square corners by itself.

**2. Draw the bar see-through.** Give its layers an `opacity`, or write colours with two more digits: `#rrggbbaa`. The last two say how solid the colour is, from `00` (not there) to `ff` (solid). `80` is about half. They work in the `fill` of a `<fill>`, and each colour of a blend can have its own:

```xml
<dock height="122" slots-at="3" padding="14" gap="4" bleed="40" glass="14">
  <fill w="w" h="h" round="14" fill="#3f9be0 #1a5596 #0a2a55" opacity="0.5"/>
  <fill x="2" y="2" w="w-4" h="h*0.5" round="12" fill="#ffffff66 #ffffff00"/>
  <fill w="w" h="h" round="14" hole="1.6" fill="#ffffff #9fd4f8 #5fb0e8" opacity="0.85"/>
</dock>
```

That is how Skyline Seven begins: a tinted pane, a soft sheen on its upper half, and a bright edge.

Is your bar a shelf that the icons stand on, lower than they are? Then the blur should only be where the shelf is. Two numbers on `<dock>` say that. Sea Glass has both:

| | |
|---|---|
| `glass-top="66"` | The blur starts so many units below the top of the bar |
| `glass-sides="28"` | And so many units in from its ends, for a shelf with slanted ends. Only for a dock: a taskbar goes from edge to edge |

`glass-top` counts for a taskbar too, so draw that as a shelf as well.

**3. Do the same for fly-outs.** A `<panel>` is glass as soon as its `opacity` is below `1`. Over a blur it may be clearer, as nothing behind it distracts from the text. Say how clear with `glass`:

```xml
<panel colour="#f4f9fe" opacity="0.84" glass="0.76" ink="#0d2238" accent="#0f6cc4" accent-ink="#ffffff" button="#dbe9f6"/>
```

With Blur my Shell this one has an opacity of `0.76`, and without it `0.84`. If you leave `glass` out, it is `0.35`.

Some advice:
- **Try it over a light and a dark wallpaper.** Icons and text have to be easy to see on both. If they aren't, make the tint more solid.
- **Try it without Blur my Shell** too. Not everybody has it.
- **Keep shadows outside the bar.** One that is drawn under a see-through bar shows through it.

## Reflections

Icons and widgets can be mirrored in the bar they stand on, as if it were polished. It works for every theme, glass or not, and with or without Blur my Shell. Say how strong, from `0` (none) to `1`, with `reflect` on your `<dock>`:

```xml
<dock height="122" slots-at="3" padding="14" gap="4" bleed="40" reflect="0.5"/>
```

A reflection is the thing itself, upside down. When an icon grows, a clock ticks or a meter rises, its reflection does the same. It begins at the foot of the icon or widget and fades towards the lower edge of the bar.

- **Leave room for it.** What is between the foot of the icons and the lower edge of the bar is all there is to see it on. Put the icons higher with a smaller `slots-at`, or make the bar higher with `height`.
- **Does your bar have a front edge**, like the shelf of Sea Glass? Say where its top ends with `reflect-to`, in units from the top of the bar. Reflections stop there.
- **Is there a gap between a widget and its reflection, or do they overlap?** Say where the widget stands with `stands-at` on its `<slot>` or `<orb>`, in units from its top. Without it, that is the lower edge of its icon, or `100` if it has none.

Your bar is drawn under the reflections, so they show on it, whatever it is made of. Separators aren't mirrored, nor is anything a slot draws below the foot, such as the small lamps of Sea Glass in front of open apps.

## What a theme is made of
These go straight into `<supertheme name="…">`. Only `<dock>` has to be there.

| | What it is | What you can say about it |
|---|---|---|
| `<colours>` | Names for colours, each a `<colour name="…" value="#rrggbb"/>` | |
| `<light/>` | Where the light comes from | `from` (−120), `height` (45), `colour` (white), [`shades`, `pixels`](#comics-and-old-games) |
| `<material/>` | Something to make things of | `name`, `dark`, `base`, `light`, `grain`, `size`, `streak`, `shine`, `gloss`, `wear`, `patina`, `patina-amount`, `turn`, [`pattern` and what goes with it](#bricks-planks-and-other-patterns), [`shades`, `pixels`](#comics-and-old-games) |
| `<define>` | A part, to be used with `<use/>` | `name`, and [settings of your own](#parts-with-settings) |
| `<dock>` | The bar | `height` (120), `slots-at` (10), `padding` (12), `gap` (8), `bleed` (30), `lower-seconds` (0.42), [`middle` (240), `ends` (60)](#icons-that-grow), [`glass`, `glass-top` (0), `glass-sides` (0)](#glass-with-blur-my-shell), [`reflect` (0), `reflect-to` (`height`)](#reflections), [`widgets`](#bring-widgets-along) |
| `<slot>` | What an app or widget stands in | `for`, `width` (100), `bleed`, `layout` |
| `<separator>` | The line between groups of apps. With `for="own"`: those the user added | `for`, `width` (20), `bleed` |
| `<badge>` | [A counter or button on an icon](#counters-and-buttons-on-icons) | `for`: `count`, `sound`, `media` or `*`, `bleed`, `layout` |
| `<focus/>` | [The ring round what the keyboard is on](#for-everyone) | `colour` (white), `edge` (black), `width` (6), `round` (14), `inset` (0) |
| `<orb>` | A meter | `for`, `place`, `size` or `width` and `height`, `shows`, `overlap` (34), `lowered`, `when="lowered"`, `bleed`, `layout` |
| `<widgets>` | A look for every widget | `material`, `accent`. In it: `<widget for="…" width="100" bleed="30">` |
| `<panel>` | Fly-outs and menus | `colour`, `opacity` (1), [`glass` (0.35)](#glass-with-blur-my-shell), `ink`, `accent`, `accent-ink`, `button`, `edges`, `font`, `round` (12), `frame` (24), `padding` (14), `bleed` |
| `<crest>` | An ornament on fly-outs, which may move. There can be 12 | `at` (`top`, `bottom`, `left`, `right`, or a corner such as `top-left`), `width`, `height`, `rise`: how far it sticks out, `bleed` |
| `<corner>` | An end of the bar | `side` (`left` or `right`), `width`, `height`, `overlap` (34), `lowered`, `when="lowered"`, `bleed`, `layout` |
| `<radial>` | The disc of the [radial dock](#the-radial-dock) | `gap` (6), `rim` (45), `bleed` |
| `<arrow>` | The button to its next page | `width`, `height`, `bleed` |
| `<topbar>` | [GNOME's top bar](#the-top-bar-and-the-rest-of-gnome) | `height` (32, from 24 to 80), `ink`, `bleed` (20) |
| `<entry>` | [What lies behind an entry of the start menu](#entries-of-the-start-menu) | `bleed` |
| `<style/>` | [A way to draw all widgets](#several-styles-for-all-widgets) | `name`, `look` |
| `<topbutton>` | What lies behind a button on it | `for`: `clock`, `activities`, `system`, `other` or `*`, `bleed` |

In brackets is what it is if you don't say.

**What `for` can be in a slot:** `app` (apps and folders), `start` (the start menu), `clock` (the digital clock), `widget` (all other widgets), or `*`. Several go in one, with spaces between them: `for="app start"`.

**`layout`** is `dock` or `taskbar`: it is only used there. Without it, it is for both. Single layers can have it too, such as `<glow layout="taskbar" …/>`.

## What you can draw with
All of these can go in anything above.

| | What it is | What you can say about it, besides its [shape](#shapes) |
|---|---|---|
| `<plate/>` | A solid piece, with light on it | `material`, `bevel` (4), `raise`, `carve="yes"`, `shadow` (0), `outline` (0), `outline-colour`, `stroke` with `ends="round"` for a line |
| `<fill/>` | Flat colour | `fill` (one colour or several), `direction="out"` for from the middle outwards, `opacity` (1), `blur` (0), `inner` for a shadow into it, `outline` (0), `outline-colour`, `pixels` |
| `<image/>` | A [picture of your own](#your-own-pictures) | `file`, `fit`, `slice`, `scale`, `opacity` (1), `frames`, `field`, `from`, `animate`, `seconds` |
| `<shader>` | [Drawn by the graphics card](#shaders), as the lines in it say | `colour`, `file`, `field`, `speed` (1), `opacity` (1), `round` |
| `<glow/>` | Light | `colour`, `opacity` (1), `blur` (6), `animate`, `seconds` (3) |
| `<icon/>` `<symbol/>` | Where the app's or widget's own picture goes | `inset`: the room round it. `<symbol/>` in the slot for widgets: `colour` (white) of the signs that Dockster draws itself |
| `<text/>` | Writing: `field`, or the words between `<text>` and `</text>` | `size` (16), `weight` (500), `font`, `colour` or `fill`, `align` (`start`, `middle`, `end`), `spacing`, `shadow`, `outline` (0), `outline-colour` |
| `<liquid/>` | Liquid in a glass ball | `cx`, `cy`, `r`, `deep`, `colour`, `bright`, `speed` (1), `veins` (0.7), `bubbles` (0.4) |
| `<bar/>` | A strip as long as your battery is full, with light running along it | `field="battery"`, `x`, `y`, `w`, `h`, `fill`, `colour` |
| `<sparks/>` | Glowing specks that rise | `x`, `y`, `w`: where they start. `rise` (60), `count` (8), `colour`, `seconds` |
| `<sheen/>` | A gleam that runs across once, for `when="hover"` | `x`, `y`, `w`, `h`, `opacity`, `seconds` |
| `<hand>` | What is in it turns like the hand of a clock. Draw it pointing up | `field`: `hour`, `minute` or `second`; `cx`, `cy`: what it turns round |
| `<cover/>` | The cover of the music that is playing | `x`, `y`, `w`, `h`, `round` |
| `<sound/>` | The [sound of the music](#the-sound-of-the-music), as it goes on | `x`, `y`, `w`, `h`, `like`, `fill` or `material`, `lit="yes"`, `opacity` |
| `<apps/>` | In `background-apps`: the app's icon | `x`, `y`, `w`, `h` |
| `<logo/>` | In `start-menu`: [the user's own logo](#the-users-own-logo) | `x`, `y`, `w`, `h` |
| `<state>` | Layers for one situation | `when` |
| `<use/>` | A part from a `<define>` | `part`, `x`, `y`, `turn`, `scale`, `flip`, and [the part's settings](#parts-with-settings) |
| `<group>` | Moves, turns, resizes or turns over what is in it, or [makes it move](#make-things-move) | `x`, `y`, `turn`, `scale`, `flip`; `animate`, `seconds`, `amount`, `delay`, `way`, `cx`, `cy` |
| `<mirror>` | What is in it, and its mirror image | `at`, `way="down"` |
| `<repeat>` | What is in it, many times (400 at most) | `every`, `from`, `to`; or `count` with `turn`, `cx`, `cy`, `x-step`, `y-step`. [So that they differ](#no-two-alike): `vary-x`, `vary-y`, `vary-turn`, `vary-scale`, `chance`, `take`, `seed` |

**Writing that can be read.** With icons of 32 pixels a slot is only about 45 pixels high, so a `size` of 16 is hardly 7 pixels there. Dockster helps: small writing gets a plain font, and it grows to 11 pixels if its box is high enough (`h`). What is too long then ends in “…”. So:

- Give small writing a box at least 26 units high, and a colour that stands out from what is behind it.
- On something that is light here and dark there, such as liquid, use `shadow`, or put a `<fill/>` behind the writing.
- Look at your theme with small icons too, not only with large ones.

A dock's icon is as large as in **Icon size** in the settings. The slot grows round it, by the `inset` you give the `<icon/>`.

`bevel`, `shadow`, `blur`, `inner` and `outline` are 100 at most: soft edges take long to draw.

## Shapes
Plates, fills and glows have one of three shapes.

| Shape | How you say it |
|---|---|
| **Box** | `x` `y` `w` `h`, with `round` for round corners or `cut` for corners cut off. `hole="3"` leaves a frame 3 wide |
| **Circle** | `cx` `cy` for its middle and `r` for how far it is to the edge. `inner-r` makes it a ring |
| **Path** | `d="M … Z"`, written as in SVG, with `M L H V C S Q T Z`. For an arc (`A`), use a curve. In Inkscape, *Path → Object to Path* does that for you |

A path can have sizes in it that follow the dock: put them in curly brackets, such as `d="M {w/2-20} 0 L {w/2+20} 0 L {w/2} 12 Z"`.

## Sizes that work themselves out
Anywhere a number goes, you can do sums with `+`, `-`, `*`, `/` and brackets. These letters stand for sizes:

| | |
|---|---|
| `w` `h` | How wide and high the thing is |
| `l` `r` | Only in `<dock>`: where the free part of the bar starts and ends, between the corners |
| `m` | Only in `<radial>`: how far from the middle the slots are |

| You want | You write |
|---|---|
| The middle | `w/2` |
| 10 from the right | `w-10` |
| A strip between the corners of a taskbar | `x="l" w="r-l"` |

One sum can have up to 1000 numbers and signs, so you won't run out.

## States and texts
**States**, for `<state when="…">`:

| | When it shows | Where |
|---|---|---|
| `hover` | The pointer is on it, or the keyboard | Slots, orbs, entries of the start menu |
| `chosen` | It is the category you see, or its menu is open | Entries of the start menu |
| `running` | The app has a window open | Slots |
| `focused` | You are using it now | Slots |
| `urgent` | It wants your attention | Slots |
| `low` | The computer is more than 90% busy | Orbs |
| `empty` | There is no meter in it | Corners |
| `raised` `lowered` | There is [room for it](#make-room-for-windows), or a window needs it | Bar, corners, large orbs |

**Texts**, for `<text field="…"/>`:

| | What it says | Where |
|---|---|---|
| `time` `date` | The time, and the day | Slot for `clock` |
| `value` | How busy, such as 42% | Orbs |
| `name` | CPU, MEM, DISK, GPU or NET | Orbs |
| `key` | 1 to 9: the app's place on the dock. It's empty while **Super + Z** shows its own numbers | Slots |

### What each widget can show
For `<widget for="…">`. All are 100 high, and 100 wide if you don't say.

| `for` | Widget | States | Texts and more |
|---|---|---|---|
| `start-menu` | Start menu | `logo`: the user chose [a logo of their own](#the-users-own-logo), or `no-logo` | `<logo/>` |
| `weather` | Weather | `clear` `partly` `cloudy` `showers` `rain` `storm` `snow` `fog` `wind`, and `day` or `night` | `temp` |
| `calendar` | Calendar | | `day` `weekday` `month` |
| `analog-clock` | Analogue clock | `seconds`: it has a second hand | `<hand>` with `hour`, `minute`, `second` |
| `notifications` | Notifications | `waiting`, and `quiet`: Do Not Disturb is on | |
| `trash` | Trash | `empty`, `items` or `full` | |
| `music` | Music | `song`: there is one, and `playing` | `title` `artist` `<cover/>` |
| `music-wide` | Music, if it shows the title too | the same | the same |
| `background-apps` | One for each app in the background, or with `together="yes"` one for all of them | | `<apps/>` |
| `workspaces` | One mark for each workspace | `current` | `number` |
| `show-desktop` | The *Show desktop button* at the end of a taskbar. Or make it [a strip in the corner](#a-strip-in-the-corner) | | |
| `notes` `mindmaps` `clipboard` `passwords` `screenshot` `magnifier` `startup` `pet` `tray` | Sticky notes, mind maps, clipboard, passwords, screenshots, magnifier, startup apps, desktop pet, system tray | | |

The digital clock is a [slot of its own](#step-5-the-clock-and-separators), and meters are [orbs](#step-6-meters-as-orbs), unless the user chooses [another look](#more-looks-for-a-widget) for them. States can be in each other: `<state when="partly"><state when="night">…` is a cloudy night.

**Only a part is different?** Dockster's signs are made of parts that you can replace. With a `<define name="sun">` of your own, all kinds of weather have your sun. The others are `moon`, `cloud` and `drop`.

### The user's own logo
In the settings, people can give the start menu the logo of their Linux system, or a picture of their own. Your theme shows it with `<logo/>`:

```xml
<widget for="start-menu">
  <plate cx="50" cy="50" r="48" material="brass" bevel="5" shadow="5"/>
  <state when="no-logo"><fill cx="50" cy="50" r="20" fill="#4dffc3"/></state>
  <state when="logo"><logo x="24" y="24" w="52" h="52"/></state>
</widget>
```

- What is in neither state is always there, such as the brass disc here.
- The logo keeps its shape, and stands in the middle of its box.
- **Without a `<logo/>`** in your start menu, the user's logo takes the place of all you drew there.
- [Other looks](#more-looks-for-a-widget) of the start menu show a logo only if they have a `<logo/>`.

### A strip in the corner
The *Show desktop button* can also be a slim strip in the very corner of the taskbar, as high as the bar. Give it a slot of its own, in place of a widget:

```xml
<slot for="show-desktop" width="22" bleed="26">
  <fill x="0" y="-3" w="w" h="122" fill="#ffffff44 #ffffff11"/>
  <state when="hover"><fill x="0" y="-3" w="w" h="122" fill="#ffffff" opacity="0.5"/></state>
</slot>
```

Dockster puts it against the edge of the screen, and a click counts on all of the bar's height. A slot begins at the top of the icons, so to fill the bar, draw from minus your dock's `slots-at`, as high as the dock's `height`. Here, those are `3` and `122`. Azure Vista and Skyline Seven have such a strip.

If a [corner](#step-10-corners-for-a-taskbar) or a large orb is at that end of your taskbar, the strip stays next to it.

### Bring widgets along
An orb looks odd with nothing in it. So when someone puts on your theme, the meters for the orbs at its ends come along by themselves: with an `<orb for="cpu" place="left">`, the processor meter does.

Is your theme made for other widgets too? Name them on `<dock>`:

```xml
<dock height="120" widgets="music digital-clock trash">
```

- **You can name** `cpu` `memory` `disk` `gpu` `network` `start-menu` `workspaces` `music` `notes` `mindmaps` `background-apps` `notifications` `tray` `digital-clock` `analog-clock` `calendar` `trash`. The others keep or send something, such as the clipboard, so only the user can switch those on.
- **When your theme goes**, so do the widgets it brought. Those the user had before stay.
- **One the user takes away** stays away until they choose a theme again. They can also turn this off, with *Bring its widgets*.

### More looks for a widget
A widget can have as many looks as you like. With `<widgets material="…">`, your theme gets more than two hundred from Dockster, all made of your materials: the music as a record, the trash as a monster, a clock on an owl. Users find them under **Widgets**: click a widget's look, then **Super themes**, and there **Look**.

![The looks of one widget in the settings](images/settings-choose-super-look.png)

To add your own, give a `<widget>` a `look`, which is a short name without spaces, and a `name` for people to read:

```xml
<widgets material="stone">
  <widget for="notes" look="kite" name="Kite">
    <plate d="M 50 4 L 84 40 L 50 96 L 16 40 Z" material="stone" bevel="6" shadow="5"/>
  </widget>
</widgets>
```

One with the same `look` as one of Dockster's takes its place. Three widgets can do more in such a look:

| `for` | States | Texts and more |
|---|---|---|
| `meter`: all meters | `over-0`, `over-10` … `over-90`: it is more than that much busy. Several show at once, so each can add a piece | `name` `value`, and `<hand field="gauge">` for a needle |
| `digital-clock` | | `time` `date`, and `hours` `minutes` apart |
| `background-apps` | | `<apps/>` |

### Several styles for all widgets
A theme can draw all its widgets in more than one way. Give the widgets of each way the same `look`, and name the ways with `<style/>`, straight in `<supertheme>`:

```xml
<style name="Fine lines"/>
<style look="tiles" name="Soft tiles"/>
<widgets material="stone">
  <widget for="notes"><use part="notes-sign"/></widget>
  <widget for="notes" look="tiles" name="Soft tiles"><use part="tile"/><use part="notes-sign" x="10" y="10" scale="0.8"/></widget>
</widgets>
```

The one without a `look` is the usual one. On the **Widgets** page of the settings, people then find **Widget style**, which changes all widgets at once. One that has no such look keeps its usual one.

![Afterglow with fine lines, soft tiles and colour tiles](images/super-themes/styles.png)

### The sound of the music
In a look for `music`, `<sound/>` moves with what is playing:

```xml
<widgets material="stone">
  <widget for="music" look="lamp" name="Lamp">
    <plate x="2" y="4" w="96" h="92" round="14" material="stone" bevel="5" shadow="5"/>
    <fill x="10" y="12" w="80" h="76" round="8" fill="#1c1712 #0a0806"/>
    <sound like="bars" x="17" y="19" w="66" h="62" fill="#ffd24a #ff7a45"/>
  </widget>
  <widget for="music-wide" look="lamp" width="600">
    <cover x="4" y="4" w="92" h="92" round="8"/>
    <sound like="bars" x="462" y="17" w="118" h="66" fill="#ffd24a #ff7a45"/>
  </widget>
</widgets>
```

- `like` is one of `bars`, `mirror`, `blocks`, `dots`, `wave`, `hills`, `icicles`, `rainbow` and `ring`. Without it, it's what the user chose as *Look of the sound*.
- `fill` is one colour or several, from top to bottom. With `material` it's made of that material's colours, and `lit="yes"` makes them shine, as on a dark screen.
- The second widget, for `music-wide` with the same `look`, is for when the song's title shows too. If you put no `<text>` in it, your theme's title and artist are added. Keep the sound **beside** the words, not behind them.
- It only moves if the user has turned on *Show the sound* in the settings. Until then it stands still.

### Counters and buttons on icons
Apps show how many notifications wait, and have small buttons to mute them or pause their music. In a theme these sit on the corners of the slot, over its frame, so they stay easy to read. Without a word from you they look as in Dockster's settings. With `<badge>` they match your theme:

```xml
<badge for="count" bleed="20">
  <plate x="0" y="0" w="w" h="100" round="50" material="brass" bevel="7"/>
  <fill x="9" y="9" w="w-18" h="82" round="41" fill="#c23a1c"/>
  <text field="count" x="10" y="10" w="w-20" h="80" size="76" weight="800" font="Sans" colour="#ffffff" align="middle"/>
</badge>
<badge for="sound media" bleed="20">
  <plate x="0" y="0" w="w" h="100" round="50" material="brass" bevel="7"/>
  <fill x="9" y="9" w="w-18" h="82" round="41" fill="#0b2a33"/>
  <use part="badge-signs"/>
</badge>
```

- A badge is always **100 high**. The one for `count` gets wider for longer numbers, so use `w`.
- They're tiny on the screen. Use a thin rim, a plain font, large signs, and colours that stand out from each other.
- `badge-signs` has all the signs. It comes with `<widgets material="…">`. To draw your own, use the states `playing`, `paused`, `sound`, `silent` and `hover`.
- Which corner they're on and how large they are is up to whoever uses your theme: that's in Dockster's settings.

## For everyone
Some people use the dock without a mouse, or need strong contrast. Dockster takes care of most of that in every theme:

- **A ring** shows what [the arrow keys](guide.md#from-icon-to-icon) are on. It's white with a dark edge, so it shows on anything. Make it fit the shape of your slots with `<focus round="50"/>`, straight in `<supertheme>`. `colour`, `edge` and `width` change the rest, but it never gets thinner than 4.
- **Numbers** for [opening things by number](guide.md#opening-things-by-number) show on every slot, and on the orbs at the ends.
- **High contrast** sets your theme aside, and the dock is black and white. Your theme comes back when it's switched off.

What you can do yourself: text that stands out from what is behind it, and a clear `hover` state, as that shows for the keyboard too.

## Recipes
Each goes at the top of your theme or into a slot. Change the numbers and see.

**Materials to start from**

```xml
<material name="gold" dark="#5a2c08" base="#c08a38" light="#fff0b0" grain="0.1" size="5" shine="1.3" gloss="30" wear="0.3"/>
<material name="steel" dark="#1a1c20" base="#7c828a" light="#ffffff" grain="0.15" streak="10" size="3" shine="0.9" gloss="24"/>
<material name="wood" dark="#2a1408" base="#8a5a30" light="#e0b888" grain="0.5" streak="12" size="5" shine="0.2" gloss="12"/>
<material name="stone" dark="#0c0c0e" base="#3c3a3c" light="#8c8884" grain="1" size="7" shine="0.15" gloss="10" wear="0.4"/>
<material name="ruby" dark="#3a0008" base="#c01020" light="#ff9a90" shine="1.6" gloss="50"/>
<material name="porcelain" dark="#9aa4b0" base="#eef0f2" light="#ffffff" shine="0.8" gloss="50"/>
```

**A gem.** Make the bevel nearly as large as the circle, and it becomes a ball:

```xml
<plate cx="50" cy="50" r="14" material="gold" bevel="4" shadow="4"/>
<plate cx="50" cy="50" r="10" material="ruby" bevel="9"/>
```

**A rivet in each corner:**

```xml
<mirror at="w/2"><mirror at="h/2" way="down">
  <plate cx="8" cy="8" r="3.5" material="gold" bevel="3" shadow="2"/>
</mirror></mirror>
```

**Embers over the app in use:**

```xml
<state when="focused">
  <sparks x="14" y="h-6" w="w-28" rise="60" count="7" colour="#ffb45a" seconds="2.8"/>
</state>
```

**Your battery as a strip of light** along the top of the bar, in `<dock>`:

```xml
<bar field="battery" x="l+20" y="4" w="r-l-40" h="4" fill="#ffe0a0 #ff8a2a" colour="#ffc060"/>
```

**An engraved line:**

```xml
<plate d="M 20 90 C 40 80 60 80 80 90" stroke="2" ends="round" material="gold" bevel="1" carve="yes"/>
```

## When something isn't right
A notification says what is wrong and where. The number is the line in your file.

| It says | What to do |
|---|---|
| *There is no `<plaet>`* | A typing mistake in the name |
| *There is no material "gold"* | Add the `<material name="gold" …/>`, or check how you spelled it |
| *`</slot>` is here, but `<state>` from line 12 is still open* | `</state>` is missing before it |
| *"…" isn't right. Is a quote or a > missing?* | Look for a `"` that isn't closed on that line |
| *"w-" isn't a size* | The sum isn't finished |
| *"redd" isn't a colour* | Colours are `#rrggbb`, or a name from your `<colours>`. Only the `fill` of a `<fill>` can have [see-through ones](#glass-with-blur-my-shell), `#rrggbbaa` |
| *A `<panel>` can't have a `<state>`* | States, texts, icons and liquid can't be on a panel. [This can](#step-8-fly-outs-and-menus) |
| *There is no picture "tile.png"* | It isn't in the theme's folder, or is spelled another way. Capitals matter |
| *"…" isn't the name of a picture* | It has to be a png, jpg, webp or svg inside the theme's folder |
| *"wvae" isn't known in a shader* | A typing mistake, or something shaders [can't use](#shaders) |
| *The part "flower" has no setting "petal"* | A typing mistake, or the `<define>` doesn't name it |
| *The part "ring" uses itself* | A `<define>` may not contain a `<use/>` of itself |

And if there is no message, but it looks wrong:

| You see | What to do |
|---|---|
| A glow or shadow is cut off in a straight line | Make `bleed` larger on the slot, orb or bar |
| Something doesn't show | Something later in the list lies over it. Move it down |
| The icon is hidden | Put `<icon/>` after your fills |
| It looks flat | Give plates more `bevel` and a `shadow`, and make `dark` and `light` differ more |
| It looks like plastic | Add some `grain`, and less `shine` |
| Nothing changes when you save | Check in the settings that **Super theme** shows your theme, and that you saved the file in **Your themes**. If so, too many programs may be following files at once: switch **Use a super theme** off and on, or log out and back in |
| A shader shows nothing | Check that numbers have a point, such as `2.0`, and that `result` isn't see-through |
| No orb | Turn its meter on under **Widgets** |
| A widget doesn't have your look | It may have been given another. Under **Widgets**, click its look, then **Super themes** and **Automatic** |
| A pearl or gem is stretched along a fly-out | It is too far from the corner. Make `frame` larger |
| Text in a fly-out is hard to read | Make `ink` and `colour` differ more |

**Lost?** Choose another theme in the settings, or turn **Use a super theme** off. Your dock is then exactly as it was.

## Keep it fast
Plates, fills and pictures cost nothing once they are drawn, so use as many as you like. Only what **moves** takes power: liquid, sparks, bars, shaders and all with `animate` or `frames`.

- Two large orbs and a few small ones are fine on any computer. Don't put a `<liquid/>` in every slot.
- Put sparks and animated glows inside a `<state>`. They rest while it isn't shown.
- Shaders cost more the larger they are. One across the bar is fine, and so is one on a fly-out: it only moves while that is open.
- **During a full-screen game or film everything stops**, on all your screens: nothing moves, and meters don't measure. It goes on where it was as soon as you leave full screen.
- Everything rests while the dock is hidden, too. On a laptop, turn on **Battery saving** under **Animations** to have it move less often on battery.

### The first time it loads
Dockster draws a theme once in the exact size your screen needs, and keeps the pictures. Meanwhile the dock stays out of sight, and a small sign near the bottom of the screen says **Loading Dockster theme…** and how far it is. You can carry on with whatever you're doing. Once everything is ready, the dock fades in as a whole.

The next time, such as when you log in again, the pictures are there already. If you change your own theme, you'll see the sign for a moment whenever you save.

## Share it
In the settings, click **Open Folder** next to **Your themes**. Your theme is a folder there, with `theme.xml` and its pictures. Compress it and send it to a friend. They unpack it into the same place on their computer, and it appears in the list. A theme without pictures can also be a single `.xml` file.

Themes are safe to try: they only say what things look like. A theme can't run programs, use the internet, or open anything but the pictures in its own folder. Shaders are checked before they're used.

Say who made it with a note at the top: `<!-- Lagoon, by Your Name. You may change and share it. -->`. And please don't use pictures, names or logos that belong to a game or company.
