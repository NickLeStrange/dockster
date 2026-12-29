// SPDX-License-Identifier: GPL-2.0-or-later
//
// The settings with a choice of a few: [value, name, what it does]. The name and the rest go on the row together.

export const MINIMIZE_EFFECTS = [
    ['black-hole', 'Black hole', 'the window is sucked into its icon, stretching into a thin, curling strand.'],
    ['magic-lamp', 'Magic lamp', 'the window is poured into its icon, like a genie going back into its lamp.'],
    ['scale', 'Scale', 'the window simply shrinks into its icon. The calmest one.'],
    ['spin', 'Spin', 'the window turns round while it shrinks into its icon.'],
    ['fold', 'Fold', 'the window folds up like a letter and slips into its icon.'],
    ['shatter', 'Shatter', 'the window breaks into pieces that fly into its icon.'],
    ['flames', 'Flames', 'the window catches fire and burns away, and its embers are drawn into the icon.'],
    ['water', 'Water', 'the window ripples, runs down into its icon, and splashes.'],
    ['pixels', 'Pixels', 'the window turns into big pixels, as in an old computer game, which drop into the icon.'],
    ['confetti', 'Confetti', 'the window goes pop, and coloured paper flutters about before it’s swept up.'],
    ['fairy-dust', 'Fairy dust', 'a magic wand passes over the window and turns it into glitter.'],
    ['hop', 'Hop', 'the window gets as small as a toy, hops along the dock, and jumps into its icon.'],
    ['jelly', 'Jelly', 'the window wobbles like jelly and slips into its icon.'],
    ['stunt', 'Stunt plane', 'the window loops the loop, trailing smoke, and dives into its icon.'],
    ['television', 'Old television',
        'the picture shrinks to a bright line, then to a dot, like an old television being switched off.'],
    ['slices', 'Slices', 'the window is sliced like bread, and the slices drop into the icon one by one.'],
    ['gnome', 'GNOME', 'the plain animation your computer comes with.'],
];
/** For opening and for closing: opening does the same in reverse. */
export const WINDOW_EFFECTS = [
    ['gnome', 'GNOME', 'the plain animation your computer comes with.'],
    ['scale', 'Scale', 'the window shrinks away into its middle. The calmest one.'],
    ['spin', 'Spin', 'the window turns round while it shrinks.'],
    ['fold', 'Fold', 'the window folds up like a letter.'],
    ['shatter', 'Shatter', 'the window breaks into pieces.'],
    ['flames', 'Flames', 'the window catches fire and burns away.'],
    ['water', 'Water', 'the window ripples and runs away like water.'],
    ['pixels', 'Pixels', 'the window falls apart into big pixels, as in an old computer game.'],
    ['confetti', 'Confetti', 'the window goes pop, and coloured paper flutters about.'],
    ['fairy-dust', 'Fairy dust', 'a magic wand turns the window into glitter.'],
    ['jelly', 'Jelly', 'the window wobbles away like jelly.'],
    ['television', 'Old television', 'the picture shrinks to a bright line, then to a dot.'],
    ['slices', 'Slices', 'the window is sliced like bread, and the slices drop away.'],
    ['iris', 'Iris', 'a circle closes round the middle of the window, as at the end of an old cartoon.'],
    ['portal', 'Portal', 'a glowing ring opens under the window, and the window drops through it.'],
    ['blinds', 'Window blinds', 'the window is made of slats, which turn away one after the other.'],
    ['zipper', 'Zip', 'the window is unzipped from top to bottom, and falls open.'],
    ['balloon', 'Balloons', 'balloons carry the window up and away.'],
    ['beam', 'Flying saucer', 'a little flying saucer beams the window up.'],
    ['ghost', 'Ghost', 'the window turns into a friendly ghost and floats off.'],
    ['glitch', 'Glitch', 'the picture jumps and breaks up, like a bad television signal.'],
];
export const RADIAL_ANIMATIONS = [
    ['vacuum', 'Vacuum',
        'icons spiral out of the middle of the screen, and are sucked back into it one after the other.'],
    ['grow', 'Grow', 'the circle grows out of the middle, and shrinks back into it.'],
    ['whirl', 'Whirl', 'the circle spins round while it grows and shrinks.'],
    ['fan', 'Fan', 'icons fan out from the top, like a hand of cards.'],
    ['pop', 'Pop', 'icons pop up one after the other.'],
];
export const RADIAL_HOLDS = [
    [false, 'Press it', 'it stays open until you press the hotkey again, or choose something.'],
    [true, 'Hold it down', 'it’s open for as long as you hold the hotkey down, and closes when you let go.'],
];
export const RADIAL_DOCKS = [
    ['shown', 'Stays as it is', 'you have both.'],
    ['edge', 'Out of sight',
        'push the mouse against its edge of the screen to see it for a moment. It’s also in the Activities overview.'],
    ['never', 'Never visible', 'it doesn’t come out at all. Only its own hotkeys can still bring it.'],
];
export const SKIP_UNITS = [
    ['s', 'Seconds', 'handy for most videos, such as 10 seconds.'],
    ['ms', 'Milliseconds', 'thousandths of a second, for very small steps. 1000 is one second.'],
];
export const SEPARATORS = [
    ['line', 'Thin line', 'one fine line.'],
    ['faded', 'Faded line', 'a line that fades away at both ends.'],
    ['double', 'Double line', 'two fine lines side by side.'],
    ['bar', 'Short bar', 'a short, thick bar with round ends.'],
    ['dots', 'Dots', 'three small dots.'],
];
export const LAUNCH_EFFECTS = [
    ['none', 'None', 'the icon stays still.'],
    ['pulse', 'Pulse', 'gently swells and shrinks.'],
    ['breathe', 'Breathe', 'slowly fades and comes back.'],
    ['ripple', 'Ripple', 'rings spread out from it, as in a pond.'],
    ['ring', 'Loading ring', 'a bright arc runs around it.'],
    ['shimmer', 'Shimmer', 'a streak of light sweeps across it.'],
    ['bounce', 'Bounce', 'jumps up and down, like a ball.'],
    ['hop', 'Hop', 'crouches, jumps once and lands softly.'],
    ['swing', 'Swing', 'swings from its top, like a shop sign.'],
    ['flip', 'Flip', 'turns over like a coin.'],
    ['spin', 'Spin', 'turns all the way round.'],
    ['rocket', 'Rocket', 'takes off on a flame, and lands again.'],
    ['fill', 'Fill up', 'goes grey, then fills with colour from the bottom up.'],
    ['assemble', 'Assemble', 'comes apart in four pieces that fly together again.'],
    ['orbit', 'Orbit', 'three small lights circle around it.'],
    ['spotlight', 'Spotlight', 'a lamp shines on it from above.'],
    ['jelly', 'Jelly', 'wobbles as if you poked it.'],
    ['popcorn', 'Popcorn', 'pops up at random, like corn in a pan.'],
    ['heartbeat', 'Heartbeat', 'beats like a heart.'],
    ['dizzy', 'Dizzy', 'sways, with stars around its head.'],
    ['confetti', 'Confetti', 'shakes like a present, and bursts into confetti once the app is there.'],
];
export const HOVER_EFFECTS = [
    ['none', 'Plain highlight', 'only a lighter tile behind it.'],
    ['lift', 'Lift', 'comes up a little, with a shadow under it.'],
    ['tile', 'Soft tile', 'a tile with a soft shine fades in behind it.'],
    ['light', 'Follow light', 'a light in the icon’s colour follows your pointer.'],
    ['slide', 'Sliding tile', 'one tile glides along from icon to icon.'],
    ['trace', 'Border trace', 'a line draws itself around the icon.'],
    ['brighten', 'Brighten', 'gets a little lighter.'],
    ['grow', 'Small grow', 'gets a little larger.'],
    ['press', 'Press in', 'gets a little smaller, like a button you press.'],
    ['underline', 'Underline', 'a line grows from the middle, below it.'],
    ['dim', 'Dim the others', 'all other icons fade.'],
    ['tilt', 'Tilt', 'leans with your pointer, like a card in your hand.'],
    ['shine', 'Glass shine', 'a streak of light sweeps across it once.'],
    ['aura', 'Aura', 'glows in its own colour.'],
    ['reflection', 'Reflection', 'comes up a little, and is mirrored below.'],
    ['magnet', 'Magnet', 'is drawn towards your pointer.'],
    ['wiggle', 'Wiggle', 'shakes from side to side for a moment.'],
    ['jelly', 'Jelly', 'wobbles as if you poked it.'],
    ['nod', 'Nod', 'nods twice, as if to say hello.'],
    ['peek', 'Peek', 'ducks, and pops up again.'],
    ['sparkles', 'Sparkles', 'small stars twinkle around it.'],
];
export const SHOW_DESKTOP_OPENS = [
    ['overview', 'Shows the overview', 'all your open windows side by side, to pick one. Click again to go back.'],
    ['desktop', 'Shows the desktop', 'puts all your windows away. Click again to bring them back.'],
];
export const ICON_MOTIONS = [
    ['none', 'None', 'the icon stays still.'],
    ['breathe', 'Breathe', 'slowly swells and shrinks.'],
    ['float', 'Float', 'drifts up and down.'],
    ['wave', 'Wave', 'one icon after the other rises, along the dock.'],
    ['swing', 'Swing', 'rocks from side to side.'],
    ['wiggle', 'Wiggle', 'shakes itself now and then.'],
    ['jelly', 'Jelly', 'wobbles as if it were made of jelly.'],
    ['heartbeat', 'Heartbeat', 'beats like a heart.'],
    ['flip', 'Flip', 'turns round like a coin now and then.'],
];
export const PANEL_MOTIONS = [
    ['gnome', 'The usual one', 'a short fade and slide, as everywhere in GNOME.'],
    ['none', 'None', 'it’s there, and gone, at once.'],
    ['fade', 'Fade', 'fades in and out.'],
    ['slide', 'Slide', 'slides out of the dock.'],
    ['grow', 'Grow', 'grows out of its icon.'],
    ['pop', 'Pop', 'springs up a little too large, and settles.'],
    ['bounce', 'Bounce', 'comes up fast and bounces.'],
    ['unroll', 'Unroll', 'rolls out from the dock like a blind.'],
    ['unfold', 'Unfold', 'opens from its middle like curtains.'],
    ['drift', 'Drift', 'comes in from the side.'],
    ['zoom', 'Zoom', 'comes from close by and settles.'],
    ['swing', 'Swing', 'swings up on the dock’s edge like a hatch.'],
    ['spin', 'Spin', 'whirls out of its icon.'],
];
/** Those of right-click menus. */
export const MENU_MOTIONS = [['same', 'The same as the fly-outs', 'whatever you chose for those, just as fast.'],
    ...PANEL_MOTIONS];
export const PANEL_STYLES = [
    ['theme', 'The usual ones', 'the colours of your GNOME theme.'],
    ['dock', 'The same as the dock', 'the dock’s colour or gradient, and its transparency.'],
    ['own', 'Your own', 'the colour or gradient you pick below.'],
];
export const INDICATOR_MOTIONS = [
    ['none', 'None', 'the marks stay still.'],
    ['breathe', 'Breathe', 'slowly fade and come back.'],
    ['blink', 'Lights', 'light up one after the other.'],
    ['pulse', 'Pulse', 'swell and shrink.'],
    ['heartbeat', 'Heartbeat', 'beat like a heart.'],
    ['bob', 'Float', 'drift up and down.'],
    ['hop', 'Hop', 'jump up and land softly.'],
    ['sway', 'Sway', 'slide from side to side.'],
    ['stretch', 'Stretch', 'grow longer and shorter.'],
];
export const INDICATOR_ARRIVALS = [
    ['none', 'None', 'the marks are simply there.'],
    ['grow', 'Grow', 'grow from nothing.'],
    ['pop', 'Pop', 'spring up a little too large, and settle.'],
    ['drop', 'Drop', 'fall out of the icon and bounce.'],
    ['rise', 'Rise', 'come up from the edge of the screen.'],
    ['slide', 'Slide', 'come in from the side.'],
    ['spin', 'Spin', 'whirl in.'],
    ['unroll', 'Unroll', 'spread out from their middle.'],
    ['flash', 'Flash', 'flash a few times first.'],
];
export const INDICATORS = [
    ['dots', 'Dots', 'a small round dot for each window.'],
    ['squares', 'Squares', 'a small square for each window.'],
    ['diamonds', 'Diamonds', 'a small diamond for each window.'],
    ['rings', 'Rings', 'a small hollow dot for each window.'],
    ['dashes', 'Dashes', 'a short dash for each window.'],
    ['line', 'Line', 'one line, longer for the app you’re using.'],
    ['segments', 'Segments', 'a line as long as the icon, cut into a piece for each window.'],
    ['outline', 'Outline', 'a thin frame around the icon.'],
    ['highlight', 'Highlight', 'a coloured tile behind the icon.'],
    ['glow', 'Glow', 'a soft light shining from behind the icon.'],
    ['pill', 'Pill', 'a small bar that stretches softly for the app you’re using, with a dot for each other window.'],
    ['lightbar', 'Light bar', 'a line under the icon that shines up behind it.'],
    ['frosted', 'Frosted tile', 'a pane of frosted glass behind the icon.'],
    ['corner', 'Corner dot', 'a shiny dot in the icon’s corner.'],
    ['fade', 'Fading line', 'a thin line that’s soft at both ends.'],
    ['neon', 'Neon tube', 'a glowing tube, brighter for the app you’re using.'],
    ['brackets', 'Brackets', 'four corners around the icon, as in a camera’s viewfinder.'],
    ['underglow', 'Underglow', 'a pool of light under the icon.'],
    ['count', 'Window count', 'a small number that says how many windows are open.'],
    ['arc', 'Arc', 'a curved line under the icon, like a smile.'],
    ['paws', 'Paw prints', 'a paw print for each window.'],
    ['hearts', 'Hearts', 'a heart for each window.'],
    ['stars', 'Stars', 'a star for each window.'],
    ['flame', 'Little flames', 'a flame for each window. It flickers for the app you’re using.'],
    ['sprout', 'Sprout', 'a tiny plant, with a leaf for each window.'],
    ['equaliser', 'Equaliser', 'bars that dance for the app you’re using.'],
    ['wave', 'Sound wave', 'a line that ripples for the app you’re using.'],
    ['muncher', 'Hungry dots', 'a hungry yellow dot that eats another one for each window.'],
    ['eyes', 'Googly eyes', 'two eyes on the icon that follow your mouse pointer.'],
    ['caterpillar', 'Caterpillar', 'one that grows with every window, and crawls for the app you’re using.'],
];
export const STACK_CHOICES = [
    ['staggered', 'Staggered', 'icons one behind the other, each a little further up.'],
    ['fanned', 'Fanned', 'icons spread like a hand of cards.'],
    ['cards', 'Cards', 'one icon, with cards peeking out behind it.'],
    ['grid', 'Grid', 'up to four small icons side by side.'],
    ['plain', 'Just the icon', 'nothing special. Only the marks beside it tell how many windows there are.'],
];
/** How a stack splits into its windows' icons (shared/stackSpread.js). */
export const STACK_SPREADS = [
    ['slide', 'Slide', 'the icons slide up out of the stack and fade in.'],
    ['spring', 'Spring', 'they shoot out a little too far, and spring back.'],
    ['pop', 'Pop', 'each pops up in its place, one after the other, like a bubble.'],
    ['deal', 'Deal', 'they are dealt from the stack like cards, spinning as they go.'],
    ['fan', 'Fan', 'the stack opens like a hand of cards, and lies down in a row.'],
    ['flip', 'Flip', 'each turns over like a coin, one after the other.'],
    ['drop', 'Drop', 'they fall into place from above, and bounce.'],
    ['roll', 'Roll', 'they roll out of the stack like wheels.'],
    ['leap', 'Leap', 'they leap out of the stack one by one, and land in their places.'],
    ['rise', 'Rise', 'they come up from the edge of the screen in a wave.'],
    ['swirl', 'Swirl', 'they whirl out of the stack in a spiral.'],
];
export const SIDES = [
    ['bottom', 'Bottom', 'under the icon.'],
    ['top', 'Top', 'above the icon.'],
    ['left', 'Left', 'to the left of the icon.'],
    ['right', 'Right', 'to the right of the icon.'],
];
export const INDICATOR_COLOURS = [
    ['app', 'Icon’s own', 'each app gets the main colour of its icon.'],
    ['accent', 'Accent colour', 'the accent colour you chose in GNOME’s settings.'],
    ['custom', 'Your colour', 'the colour you pick below, for every app.'],
    ['gradient', 'Your gradient', 'several colours that run into each other along the marks. Pick them below.'],
    ['off', 'Off', 'no colour: plain white, or dark grey if the dock is a light colour.'],
];
export const BADGE_CONTENTS = [
    ['number', 'A number', 'how many notifications are waiting. More than 99 shows as 99+.'],
    ['blank', 'Blank', 'just the shape, without a number.'],
];
export const BADGE_PLACES = [
    ['top-left', 'Top left', 'the icon’s upper left corner.'],
    ['top-right', 'Top right', 'the icon’s upper right corner.'],
    ['bottom-left', 'Bottom left', 'the icon’s lower left corner.'],
    ['bottom-right', 'Bottom right', 'the icon’s lower right corner.'],
    ['centre', 'Centre', 'the middle of the icon.'],
];
export const BADGE_SHAPES = [
    ['circle', 'Round', 'a circle.'],
    ['rounded', 'Rounded square', 'a square with soft corners.'],
    ['square', 'Square', 'a square with sharp corners.'],
    ['diamond', 'Diamond', 'a square standing on its corner.'],
    ['triangle', 'Triangle', 'like a warning sign.'],
    ['hexagon', 'Hexagon', 'six sides, like a honeycomb.'],
    ['star', 'Star', 'five points. What’s in it is small, so it’s best with a larger size.'],
];
export const DROP_ACTIONS = [
    ['ask', 'Ask each time', 'a small menu asks whether to move or copy them.'],
    ['move', 'Move', 'they go to the folder and leave the place they were in.'],
    ['copy', 'Copy', 'the folder gets a copy, and the originals stay where they are.'],
];
export const CALENDAR_SHOWS = [
    ['day', 'Day', 'only the day, such as 24.'],
    ['day-month', 'Day and month', 'the day, with the month above it.'],
    ['weekday-day', 'Weekday and day', 'the day, with the day of the week above it.'],
    ['weekday-day-month', 'Weekday, day and month', 'the day of the week, the day and the month.'],
    ['day-month-year', 'Day, month and year', 'the month, the day and the year.'],
    ['numbers', 'Numbers: day and month', 'the date in figures, in your region’s order, such as 24/12.'],
    ['numbers-year', 'Numbers: day, month and year', 'the date in figures with the year, such as 24/12/2026.'],
];
export const TIME_FORMATS = [
    ['system', 'Same as the top bar', 'whatever you chose in GNOME’s Settings.'],
    ['24', '24 hours', 'such as 14:05.'],
    ['12', '12 hours', 'such as 2:05.'],
    ['12-ampm', '12 hours with AM or PM', 'such as 2:05 PM.'],
];
export const WEATHER_FROM = [
    ['ask', 'Not chosen yet', 'the widget asks you when you click it.'],
    ['here', 'Where you are', 'uses GNOME’s location service, and follows you when you travel.'],
    ['city', 'A city', 'the one you choose below.'],
];
export const WEATHER_UNITS = [
    ['system', 'Same as this PC', 'what is usual in your country.'],
    ['celsius', 'Celsius', 'water freezes at 0° and boils at 100°.'],
    ['fahrenheit', 'Fahrenheit', 'water freezes at 32° and boils at 212°.'],
];
export const METER_SHOWS = [
    ['busy', 'How busy it is', 'in percent. Point at a meter to see its temperature.'],
    ['temperature', 'How hot it is',
        'in the unit you chose for the weather. A meter turns red when its part is nearly too hot.'],
    ['both', 'Both together', 'how busy it is, with the temperature beside its name.'],
];
export const POSITIONS = [
    ['bottom', 'Bottom', 'along the bottom of the screen.'],
    ['top', 'Top', 'along the top of the screen, just below GNOME’s own bar if that’s there.'],
    ['left', 'Left', 'down the left side of the screen.'],
    ['right', 'Right', 'down the right side of the screen.'],
];
export const ALIGNED_ACROSS = [
    ['start', 'On the left', 'in the left corner.'],
    ['centre', 'In the middle', 'halfway along the edge.'],
    ['end', 'On the right', 'in the right corner.'],
];
export const ALIGNED_DOWN = [
    ['start', 'At the top', 'in the upper corner.'],
    ['centre', 'In the middle', 'halfway along the edge.'],
    ['end', 'At the bottom', 'in the lower corner.'],
];
export const TASKBAR_APPS = [
    ['left', 'On the left', 'next to the start menu.'],
    ['centre', 'In the middle', 'always in the middle of the screen, whatever is on either side.'],
];
export const TASKBAR_START = [
    ['left', 'At the far left', 'in the corner of the screen.'],
    ['centre', 'In the middle', 'just before your apps, if those are in the middle too.'],
];
export const NOTIFICATION_PLACES = [
    ['top', 'Top middle', 'where GNOME always has them.'],
    ['top-left', 'Top left', 'the upper left corner.'],
    ['top-right', 'Top right', 'the upper right corner.'],
    ['bottom', 'Bottom middle', 'the lower edge, clear of the dock.'],
    ['bottom-left', 'Bottom left', 'the lower left corner.'],
    ['bottom-right', 'Bottom right', 'the lower right corner.'],
];
export const SYSTEM_POPUP_PLACES = [
    ['bottom', 'Bottom middle', 'where GNOME always has it, but clear of the dock.'],
    ['bottom-left', 'Bottom left', 'the lower left corner.'],
    ['bottom-right', 'Bottom right', 'the lower right corner.'],
    ['centre', 'Middle of the screen', 'right in the centre.'],
    ['top', 'Top middle', 'the upper edge, clear of the top bar and the dock.'],
    ['top-left', 'Top left', 'the upper left corner.'],
    ['top-right', 'Top right', 'the upper right corner.'],
];
export const DRAG_OFF = [
    ['ask', 'Ask each time', 'a small menu lets you choose.'],
    ['remove', 'Remove it', 'it’s gone from the dock. You can undo that for a moment.'],
    ['desktop', 'Put it on the desktop', 'it moves to where you let go.'],
    ['nothing', 'Nothing', 'it goes back to its place on the dock.'],
];
export const HIDE_MODES = [
    ['intellihide', 'Smart', 'the dock stays in view until a window covers it, such as one that fills the screen.'],
    ['dodge', 'Dodge', 'the dock gets out of the way as soon as a window comes near. You choose how near below.'],
    ['autohide', 'Always', 'the dock stays hidden until you push the mouse pointer against its edge of the screen.'],
    ['fixed', 'Never', 'the dock is always in view, and windows don’t cover it.'],
];

export const SOLID_WHEN = [
    ['never', 'Never', 'the dock always looks the same.'],
    ['maximised', 'A window is maximised', 'while a window fills the screen.'],
    ['near', 'A window comes near',
        'while a window fills the screen, covers the dock or comes near it. You choose how near.'],
];
export const SOLID_FILLS = [
    ['same', 'The dock’s own colours', 'the colour or gradient you chose above, only less see-through.'],
    ['usual', 'The default colour', 'the dark grey the dock came with.'],
    ['other', 'Another colour', 'the colour you pick below.'],
];
export const FILLS = [
    ['solid', 'One colour', 'the colour above.'],
    ['linear', 'Straight', 'the colours run into each other from one side to the other.'],
    ['reflected', 'Mirrored', 'starts in the middle and is the same on both sides.'],
    ['radial', 'Round', 'spreads out from the middle in ovals.'],
    ['diamond', 'Diamond', 'spreads out from the middle in diamonds.'],
    ['sweep', 'Sweep', 'goes round the middle, like the hand of a clock.'],
    ['bands', 'Stripes', 'each colour is a stripe of its own.'],
];
export const HIDE_ANIMATIONS = [
    ['slide', 'Slide', 'the dock slides off the edge of the screen and back.'],
    ['slide-fade', 'Slide and fade', 'it slides away while it fades.'],
    ['fade', 'Fade', 'it fades away where it is.'],
    ['shrink', 'Shrink', 'it gets smaller and fades into the edge of the screen.'],
    ['bounce', 'Bounce', 'it slides with a little swing, like something on a spring.'],
    ['glide', 'Glide', 'it slides very softly: it starts slowly and comes to rest slowly.'],
    ['sink', 'Sink', 'it sinks a little way towards the edge of the screen while it fades.'],
    ['recede', 'Step back', 'it takes a small step back and fades, without leaving its place.'],
    ['curtain', 'Curtain', 'it draws together towards its middle, and opens again like a curtain.'],
    ['tilt', 'Tilt', 'it tips back round its edge, like a lid being closed.'],
];
export const DISPLAY_CHOICES = [
    ['primary', 'Main display', 'only the one with GNOME’s top bar.'],
    ['all', 'All displays', 'every display has its own dock.'],
    ['chosen', 'Displays you choose', 'switch them on below.'],
];
export const TILE_LOOKS = [
    ['glass', 'Coloured glass',
        'clear glass in the colour of the app’s icon, stronger towards the bottom. The app you’re using glows, as if lit.'],
    ['plain', 'Plain', 'a tile a little lighter than the taskbar.'],
];
export const FLY_OUT_LOOKS = [
    ['chevron', 'Slim arrow', 'two thin lines.'],
    ['triangle', 'Solid arrow', 'a filled triangle with round corners.'],
    ['disc', 'Round button', 'a solid circle with an arrow in it.'],
    ['dot', 'Dot', 'a single dot.'],
    ['dots', 'Three dots', 'three small dots in a row.'],
    ['squares', 'Four squares', 'four small squares, like a tiny set of widgets.'],
    ['bar', 'Line', 'a short, solid line.'],
    ['arrow', 'GNOME', 'the arrow GNOME itself uses.'],
];

export const BACKUP_TIMES = [
    ['off', 'Do nothing', 'you make backups yourself.'],
    ['ask', 'Offer a backup', 'a message asks whether to make one.'],
    ['auto', 'Back up by itself', 'one is made without asking.'],
];

export const KEEP_TIMES = [
    [1, 'An hour', 'older things are removed.'],
    [24, 'A day', 'older things are removed.'],
    [168, 'A week', 'older things are removed.'],
    [720, 'A month', 'older things are removed.'],
    [2160, 'Three months', 'older things are removed.'],
    [8760, 'A year', 'older things are removed.'],
    [0, 'Always', 'until you remove them yourself.'],
];
export const KEEP_COUNTS = [
    [50, '50', 'when there are more, the oldest are removed.'],
    [200, '200', 'when there are more, the oldest are removed.'],
    [1000, '1000', 'when there are more, the oldest are removed.'],
    [5000, '5000', 'when there are more, the oldest are removed.'],
    [0, 'All of them', 'there is no limit.'],
];
export const ASK_AGAIN = [
    [0, 'Every time', 'it locks as soon as you close it.'],
    [1, 'After a minute', 'counted from when you close it.'],
    [5, 'After 5 minutes', 'counted from when you close it.'],
    [15, 'After 15 minutes', 'counted from when you close it.'],
    [60, 'After an hour', 'counted from when you close it.'],
];
export const CLEAR_TIMES = [
    [10, 'After 10 seconds', 'long enough to paste it straight away.'],
    [30, 'After 30 seconds', 'long enough to paste it.'],
    [60, 'After a minute', 'if you need a little longer.'],
    [300, 'After 5 minutes', 'if you take your time.'],
    [0, 'Never', 'it’s there until you copy something else.'],
];

export const DOCK_KEYS = [
    ['both', 'Numbers, then letters', '1 to 9 and 0 for the first ten, then letters.'],
    ['numbers', 'Only numbers', '1 to 9 and 0, for the first ten things.'],
    ['letters', 'Only letters', 'from A on. The keys below are left out.'],
];

export const TOP_BAR_MODES = [
    ['shown', 'Always shown', 'the top bar stays where it is.'],
    ['maximised', 'Only with a maximised window', 'it’s hidden until a window fills the screen. Not for games.'],
    ['smart', 'Hide when covered', 'it goes when a window is in its place, and comes back after.'],
    ['dodge', 'Dodge windows', 'it goes before a window gets to it. You choose how near.'],
    ['never', 'Never shown', 'it’s always hidden.'],
];

export const CLOCK_CLICKS = [
    ['alarms', 'Alarms and stopwatch', 'opens them on the dock.'],
    ['app', 'Your clocks app', 'opens GNOME’s Clocks, if you have it, or else the calendar in the top bar.'],
];

export const CALENDAR_CLICKS = [
    ['fly-out', 'A calendar on the dock', 'shows what’s in your calendar, and the public holidays.'],
    ['app', 'Your calendar app', 'opens the app chosen below.'],
];

export const CALENDAR_VIEWS = [
    ['day', 'Day', 'one day, with all there is to know.'],
    ['week', 'Week', 'seven days, with the time and place of each thing.'],
    ['month', 'Month', 'the whole month, with only the names.'],
];

export const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'].map(letter => [letter, letter.toUpperCase()]);

/** Middle click, and clicks with Shift or Ctrl held */
export const APP_CLICKS = [
    ['new-window', 'New window', 'opens another window of the app.'],
    ['quit', 'Quit', 'closes the app. It may ask you to save first.'],
    ['kill', 'Kill', 'stops the app at once, after asking you. For an app that hangs.'],
    ['minimize', 'Minimise', 'puts its windows away, or brings them back.'],
    ['mute', 'Mute', 'turns its sound off, or on again.'],
    ['hide', 'Hide icon', 'takes its icon off the dock until you want it back.'],
    ['terminal', 'Open in a terminal', 'starts it in a terminal, where you can read what it says.'],
    ['administrator', 'Open as administrator', 'starts it with full rights, after asking for your password.'],
    ['nothing', 'Nothing', 'it does nothing.'],
];
/** Clicking the app in use */
export const CLICKS_IN_USE = [
    ['minimize', 'Minimise', 'puts its windows away. Click again to bring them back.'],
    ['cycle', 'Next window', 'goes to the app’s next window. With only one, it’s put away.'],
    ['previews', 'Show its windows', 'opens small pictures of its windows to choose from.'],
    ['nothing', 'Nothing', 'it does nothing.'],
];
/** Turning the mouse wheel on an app */
export const APP_WHEELS = [
    ['volume', 'Volume', 'makes an app that’s playing sound louder or softer.'],
    ['windows', 'Windows', 'goes through the app’s windows, one by one.'],
    ['both', 'Both', 'changes the volume of an app that’s playing sound, and goes through the windows of others.'],
    ['nothing', 'Nothing', 'it does nothing.'],
];
export const DRIVE_CHOICES = [
    ['none', 'None', 'no drives on the dock.'],
    ['removable', 'Those you can unplug', 'USB sticks, memory cards, external drives and discs.'],
    ['all', 'All', 'every drive that’s open in Files, also those inside your computer and on your network.'],
];
export const MUSIC_SHOWS = [
    ['cover', 'The cover', 'only the picture of the album.'],
    ['cover-title', 'Cover and title', 'the picture, with the song and who it’s by beside it.'],
];
export const CONTRAST_CHOICES = [
    ['gnome', 'As in GNOME’s settings', 'it follows High Contrast, on GNOME’s page Accessibility.'],
    ['always', 'Always', 'also while that’s off.'],
    ['never', 'Never', 'the dock keeps the colours you gave it.'],
];
export const SOUND_LOOKS = [
    ['bars', 'Bars', 'they jump up from the bottom.'],
    ['mirror', 'Bars from the middle', 'they grow up and down at once.'],
    ['blocks', 'Blocks', 'stacks of little blocks, as on an old hi-fi.'],
    ['dots', 'Dots', 'a row of dots that swell.'],
    ['wave', 'Wave', 'a line that ripples.'],
    ['hills', 'Hills', 'a line with a filled landscape below it.'],
    ['icicles', 'Icicles', 'bars that hang from the top.'],
    ['rainbow', 'Rainbow', 'bars in colours, from the bass to the high notes.'],
    ['glow', 'Glow', 'a light behind the cover that swells with the bass.'],
];
export const AROUND = [
    ['interface', 'GNOME’s own colour', 'light or dark, like the windows of your apps.'],
    ['accent', 'Accent colour', 'the one you chose in your computer’s settings.'],
    ['own', 'Your own colour', 'the one you choose below.'],
    ['transparent', 'See-through', 'whatever it’s pasted on shows.'],
];
export const PET_COATS = [
    ['ginger', 'Ginger tabby'], ['grey', 'Grey tabby'], ['tuxedo', 'Tuxedo'], ['siamese', 'Siamese'],
    ['calico', 'Calico'], ['bengal', 'Bengal'], ['russian', 'Russian Blue'], ['black', 'Black'],
    ['white', 'White with odd eyes'],
];
export const PET_NATURES = [
    ['playful', 'Playful', 'loves to hunt your pointer, and gets the zoomies when petted too much.'],
    ['calm', 'Calm', 'likes to sleep and rest, and can be petted for long.'],
    ['grumpy', 'Grumpy', 'has soon had enough of petting, and says so.'],
];
export const PET_SIZES = [[1, 'Small'], [2, 'Medium'], [3, 'Large']];
export const MAGNIFIER_SHAPES = [
    ['screen', 'The whole screen', 'everything gets larger, and the view follows the pointer.'],
    ['lens', 'A lens', 'only what’s around the pointer gets larger, as under a magnifying glass.'],
    ['top', 'The top half', 'the upper half of the screen shows what’s at the pointer, larger.'],
    ['bottom', 'The bottom half', 'the lower half of the screen shows what’s at the pointer, larger.'],
    ['left', 'The left half', 'the left half of the screen shows what’s at the pointer, larger.'],
    ['right', 'The right half', 'the right half of the screen shows what’s at the pointer, larger.'],
];
export const ICON_TINTS = [
    ['none', 'Their own colours', 'icons look the way their makers drew them.'],
    ['grey', 'Black and white', 'all the colour is taken out.'],
    ['accent', 'Accent colour', 'all in the accent colour you chose in GNOME’s settings.'],
    ['colour', 'Your colour', 'all in the colour you pick below.'],
];
/** The hotkeys: [setting, name, what it does] */
export const HOTKEYS = [
    ['key-dock', 'Use the dock by keyboard',
        'Shows a number or letter on everything on the dock. Press one to open it.'],
    ['key-apps', 'Open your apps',
        'Opens the start menu. If you don’t have that on the dock, or have Show Apps too, it shows all your apps instead.'],
    ['key-toggle-dock', 'Hide or show the dock', 'The dock stays away, or stays in view, until you press it again.'],
    ['key-screenshot', 'Take a screenshot',
        'Choose what to take, and then draw on it. It works without the camera on the dock too.'],
    ['key-record', 'Record a video of the screen',
        'Choose what to record, and draw on it meanwhile. Press it again to stop.'],
    ['key-magnifier', 'Switch the magnifier on or off', 'It works without the magnifier on the dock too.'],
    ['key-zoom-in', 'Zoom in', 'Makes everything a step larger, and switches the magnifier on if it’s off.'],
    ['key-zoom-out', 'Zoom out', 'Makes everything a step smaller, until it has its normal size again.'],
    ['key-radial', 'Open the radial dock', 'Your apps and widgets in a circle, in the middle of the screen.'],
    ['key-pip', 'Picture in picture',
        'Keeps the video that’s playing in view, in a small picture on top of everything. Press it again to close that.'],
    ['key-hide-icon', 'Hide or show an app’s icon', 'For the app you’re using. The app itself stays open.'],
    ['key-settings', 'Open these settings', 'From anywhere, without the mouse.'],
];
