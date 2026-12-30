// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the looks of the widgets (shared/looks.js) are called, by the setting that chooses one.

/** Those all buttons have. */
const BUTTON = {
    classic: 'Classic', line: 'Line', soft: 'Soft tile', round: 'Round', glass: 'Glass', neon: 'Neon sign',
    sticker: 'Sticker', jelly: 'Jelly', gold: 'Gold',
};

const DOCK = {
    'digital-clock-look': {
        plain: 'Plain', card: 'Card', stacked: 'Stacked', flip: 'Flip clock', lcd: 'Digital watch',
        date: 'With the date', neon: 'Neon sign',
        terminal: 'Computer terminal', departures: 'Departures board', sweets: 'Sweets', chalk: 'Chalkboard',
        keys: 'Keyboard keys', blocks: 'Toy blocks',
        cat: 'Cat', robot: 'Robot', cloud: 'Cloud', toaster: 'Toaster', handheld: 'Handheld game', sunset: 'Sunset',
        binary: 'Binary lights',
    },
    'analog-clock-look': {
        classic: 'Classic', numbers: 'Numbers', minimal: 'Minimal', night: 'Night', station: 'Station', cat: 'Cat',
        owl: 'Owl', pizza: 'Pizza',
        melon: 'Watermelon', sunflower: 'Sunflower', record: 'Vinyl record', doughnut: 'Doughnut', egg: 'Fried egg',
        neon: 'Neon sign', radar: 'Radar',
        clockwork: 'Clockwork', space: 'Outer space', lemon: 'Lemon', ladybird: 'Ladybird', panda: 'Panda',
    },
    'calendar-look': {
        classic: 'Classic', dark: 'Dark', minimal: 'Minimal', accent: 'Bold colour', notebook: 'Notebook',
        tearoff: 'Tear-off pad', blocks: 'Wooden blocks',
        chalk: 'Chalkboard', neon: 'Neon sign', cat: 'Cat', bear: 'Bear', polaroid: 'Instant photo',
        stamp: 'Postage stamp', cake: 'Cake', ghost: 'Ghost',
        ticket: 'Ticket', pixel: 'Pixels', leaf: 'Leaf', moon: 'Moon', gift: 'Present',
    },
    'weather-look': {
        plain: 'Plain', card: 'Card', ring: 'Ring', sky: 'Living sky', glass: 'Glass', sunpath: 'Path of the sun',
        curve: 'Next twelve hours', gnome: 'GNOME',
        pill: 'GNOME button', days: 'Three days', friend: 'Weather friend', window: 'Window', snowglobe: 'Snow globe',
        thermometer: 'Thermometer',
        television: 'Television', neon: 'Neon sign', porthole: 'Porthole', balloon: 'Hot-air balloon',
        chalk: 'Chalkboard', postcard: 'Postcard',
    },
    'meter-look': {
        ring: 'Rings', bar: 'Bars', graph: 'Graphs', speedometer: 'Speedometer', thermometer: 'Thermometer',
        battery: 'Battery', potion: 'Magic potion',
        lights: 'Row of lights', blocks: 'Stack of blocks', coffee: 'Coffee cup', heart: 'Heart', longcat: 'Long cat',
        rocket: 'Rocket', plant: 'Growing plant',
        fishbowl: 'Fishbowl', moon: 'Moon', pizza: 'Pizza', neon: 'Neon sign', mood: 'Mood', circuit: 'Computer chip',
    },
    'notifications-look': {
        line: 'Slim bell', solid: 'Solid bell', tile: 'Bell on a tile', bubble: 'Speech bubble', dot: 'Dot',
        gnome: 'GNOME', golden: 'Golden bell',
        neon: 'Neon sign', desk: 'Reception bell', mailbox: 'Mailbox', letter: 'Letter', cat: 'Cat with a bell',
        owl: 'Owl', ghost: 'Ghost',
            duck: 'Rubber duck',
        robot: 'Robot', bee: 'Bee', lantern: 'Lantern', gift: 'Present', saucer: 'Flying saucer',
    },
    'trash-look': {
        system: 'Same as your icons', line: 'Line', steel: 'Steel bin', pedal: 'Pedal bin', wheelie: 'Wheelie bin',
        basket: 'Waste paper basket',
        recycling: 'Recycling bin', monster: 'Hungry monster', catbox: 'Cat in a box', blackhole: 'Black hole',
        toilet: 'Toilet', shark: 'Shark',
        shredder: 'Shredder', volcano: 'Volcano', robot: 'Robot', frog: 'Frog', raccoon: 'Raccoon',
        cauldron: 'Cauldron', pelican: 'Pelican', neon: 'Neon sign',
    },
    'tray-look': {
        tile: 'Tile', row: 'Row', pill: 'Pill', volume: 'Volume', gear: 'Gear', trafficlight: 'Traffic light',
        robot: 'Robot', balloons: 'Balloons',
        clover: 'Lucky clover', paw: 'Paw', dice: 'Dice', cassette: 'Cassette tape', gamepad: 'Game controller',
        ladybird: 'Ladybird', train: 'Train',
        planets: 'Planets', washing: 'Washing line', icecream: 'Ice cream', filmstrip: 'Film strip', neon: 'Neon sign',
    },
    'workspaces-look': {
        dots: 'Dots', bars: 'Bars', numbers: 'Numbers', names: 'Names', screens: 'Little screens', single: 'One tile',
        paws: 'Paw prints', planets: 'Planets',
        dice: 'Dice', muncher: 'Dot muncher', caterpillar: 'Caterpillar', lilypads: 'Frog on lily pads', train: 'Train',
        bulbs: 'Light bulbs',
        chicks: 'Eggs and chicks', sweets: 'Sweets', ghosts: 'Ghosts', houses: 'Little houses', flowers: 'Flowers',
        neon: 'Neon signs',
    },
    'background-apps-look': {
        icons: 'Side by side', bubbles: 'Soap bubbles', coins: 'Gold coins', polaroids: 'Instant photos',
        balloons: 'Balloons', lilypads: 'Lily pads',
        lanterns: 'Paper lanterns', train: 'Train', cookies: 'Cookies', neon: 'Neon signs', single: 'All in one',
        jar: 'Jam jar', fishbowl: 'Fishbowl',
        basket: 'Picnic basket', saucer: 'Flying saucer', backpack: 'Backpack', nest: 'Nest', chest: 'Treasure chest',
        snowglobe: 'Snow globe',
            teacup: 'Teacup',
    },
    'start-menu-look': {
        plain: 'Plain', tile: 'Tile', disc: 'Round button', neon: 'Neon sign', cookie: 'Cookie', planet: 'Planet',
        paw: 'Paw', shield: 'Shield', gem: 'Gem',
        flower: 'Flower', cloud: 'Cloud', television: 'Television', balloon: 'Balloon', sun: 'Sun',
        saucer: 'Flying saucer', heart: 'Heart',
        jelly: 'Jelly', medal: 'Medal', lilypad: 'Lily pad', egg: 'Fried egg',
    },
    'notes-look': {
        ...BUTTON, happy: 'Happy note', notebook: 'Notebook', pencil: 'Pencil', corkboard: 'Cork board',
        scroll: 'Scroll', paperplane: 'Paper plane',
        typewriter: 'Typewriter', cat: 'Cat', lightbulb: 'Bright idea', octopus: 'Octopus', toast: 'Toast',
    },
    'mindmaps-look': {
        ...BUTTON, brain: 'Bright mind', tree: 'Tree', spider: 'Spider', jellyfish: 'Jellyfish',
        dandelion: 'Dandelion', treasuremap: 'Treasure map', planets: 'Planets', compass: 'Compass',
        network: 'Network', snowflake: 'Snowflake', bubbles: 'Thought bubbles',
    },
    'clipboard-look': {
        ...BUTTON, happy: 'Happy clipboard', scissors: 'Scissors', glue: 'Pot of glue', paperclip: 'Paper clip',
        peg: 'Clothes peg', stapler: 'Stapler',
        crab: 'Crab', sandwich: 'Sandwich', squirrel: 'Squirrel', copier: 'Copier', magnet: 'Magnet',
    },
    'passwords-look': {
        ...BUTTON, padlock: 'Sleepy padlock', goldkey: 'Golden key', safe: 'Safe', chest: 'Treasure chest',
        shield: 'Shield', castle: 'Castle',
        fingerprint: 'Fingerprint', spy: 'Spy', dragon: 'Dragon', dog: 'Guard dog', vault: 'Bank vault',
    },
    'screenshot-look': {
        ...BUTTON, happy: 'Happy camera', instant: 'Instant camera', lens: 'Big lens', film: 'Roll of film',
        photo: 'Photo', eye: 'Eye', movie: 'Film camera',
        binoculars: 'Binoculars', periscope: 'Periscope', chameleon: 'Chameleon', birdie: 'Watch the birdie',
    },
    'magnifier-look': {
        ...BUTTON, happy: 'Happy magnifier', detective: 'Detective', spectacles: 'Spectacles', owl: 'Owl',
        telescope: 'Telescope', microscope: 'Microscope', ant: 'Ant', snail: 'Snail', monocle: 'Monocle',
        fishbowl: 'Fish bowl', flower: 'Flower',
    },
    'startup-look': {
        ...BUTTON, rocket: 'Rocket', rooster: 'Rooster', sunrise: 'Sunrise', coffee: 'Morning coffee',
        sprout: 'Sprout', trafficlight: 'Traffic light', racecar: 'Racing car', sneaker: 'Running shoe',
        jackbox: 'Jack-in-the-box', popper: 'Party popper', robot: 'Robot',
    },
    'pet-look': {
        ...BUTTON, pawprint: 'Paw print', gingercat: 'Ginger cat', blackcat: 'Black cat', siamese: 'Siamese cat',
        boxcat: 'Cat in a box', wool: 'Ball of wool', fish: 'Fish', toymouse: 'Toy mouse', milk: 'Bowl of milk',
        loaf: 'Cat loaf', collar: 'Collar with a bell',
    },
    'music-look': {
        classic: 'Classic', card: 'Card', light: 'White', glass: 'Glass', neon: 'Neon sign', record: 'Vinyl record',
        disc: 'Shiny disc', cassette: 'Cassette tape', radio: 'Old radio', boombox: 'Boombox',
        pocketplayer: 'Pocket player', headphones: 'Headphones', cat: 'Cat', robot: 'Robot', aurora: 'Northern lights',
        sheet: 'Sheet music', piano: 'Piano', stage: 'Stage lights', bubblegum: 'Bubblegum', terminal: 'Terminal',
        equaliser: 'Equaliser', soundwave: 'Sound wave', soundring: 'Ring', ledmatrix: 'Light matrix',
    },
};

const same = {same: 'Same as on the dock'};

const DESKTOP = {
    'desktop-digital-look': {
        ...same, headline: 'Headline', poster: 'Poster', flipboard: 'Flip board', city: 'City at night',
        neonsign: 'Neon sign', cinema: 'Cinema',
            aquarium: 'Aquarium',
        airport: 'Airport board', words: 'The time in words', radio: 'Old radio',
    },
    'desktop-analog-look': {
        ...same, sunburst: 'Sunburst', cuckoo: 'Cuckoo clock', grandfather: 'Grandfather clock', tower: 'Clock tower',
        tomcat: 'Tomcat',
            pocketwatch: 'Pocket watch',
        alarm: 'Alarm clock', ferriswheel: 'Ferris wheel', orrery: 'Planets', daydial: 'Day and night',
    },
    'desktop-calendar-look': {
        ...same, month: 'The month', glass: 'Glass', picture: 'With a picture', week: 'This week',
        today: 'Today, large', neon: 'Neon sign',
            chalkboard: 'Chalkboard',
        chocolates: 'Box of chocolates', corkboard: 'Cork board', year: 'The whole year',
    },
    'desktop-weather-look': {
        ...same, panorama: 'Panorama', week: 'The days ahead', hours: 'The hours ahead', island: 'Floating island',
        catwindow: 'Cat at the window',
        newspaper: 'Newspaper', barometer: 'Barometer', studio: 'Television studio', curve: 'Curve',
        outfit: 'Dressed for the weather',
    },
    'desktop-meter-look': {
        ...same, dashboard: 'Car dashboard', chart: 'Chart', equaliser: 'Equaliser', tower: 'Tower block',
        lavalamp: 'Lava lamp', oscilloscope: 'Oscilloscope',
        factory: 'Factory', dragon: 'Dragon', race: 'Car race', balloon: 'Hot-air balloon',
        processor: 'Processor chip', terminal: 'Terminal', serverrack: 'Server rack', ledmatrix: 'Light matrix',
        nixietubes: 'Nixie tubes',
        coolingfan: 'Cooling fan', report: 'Report', halfgauge: 'Half gauge', columns: 'Columns',
        boardroom: 'Boardroom', reactor: 'Reactor',
        radar: 'Radar', cockpit: 'Cockpit', warpdrive: 'Warp drive', hologlobe: 'Hologram globe',
        healthbar: 'Health bar', bossbattle: 'Boss battle',
        arcademachine: 'Arcade machine', levelup: 'Level up', fallingblocks: 'Falling blocks',
        manapotion: 'Mana potion',
        enchantedsword: 'Enchanted sword', volcano: 'Volcano', crystalball: 'Crystal ball', neonring: 'Neon rings',
        brokensignal: 'Broken signal',
        neonskyline: 'Neon skyline', solarpanels: 'Solar panels', treeoflife: 'Tree of life', windpower: 'Wind power',
    },
    'desktop-music-look': {
        ...same, nowplaying: 'Now playing', poster: 'Poster', turntable: 'Record player', boombox: 'Boombox',
        cassette: 'Cassette tape', jukebox: 'Jukebox', concert: 'Concert', gramophone: 'Gramophone',
        catband: 'Cat band', pocketplayer: 'Pocket player',
    },
    'desktop-card-look': {
        ...same, glass: 'Glass', light: 'White', sunrise: 'Sunrise', neon: 'Neon sign', paper: 'Paper', wood: 'Wood',
        ticket: 'Ticket', speech: 'Speech bubble',
        cassette: 'Cassette tape', cloud: 'Cloud',
    },
};

/** The themes, which every widget has; the large meters have more looks of their own instead. */
const THEME_NAMES = {
    circuitboard: 'Circuit board', hologram: 'Hologram', codeeditor: 'Code editor', blueprint: 'Blueprint',
    pixelquest: 'Pixel quest', arcadehall: 'Arcade hall', gaminglights: 'Gaming lights',
    legendaryloot: 'Legendary loot',
    executive: 'Executive', marble: 'Marble', swissposter: 'Swiss poster',
    dragonfire: 'Dragon fire', ancientrunes: 'Ancient runes', thunderstorm: 'Thunderstorm',
    starship: 'Starship', spacestation: 'Space station', liquidchrome: 'Liquid chrome',
    neoncity: 'Neon city', glitched: 'Glitch', streettech: 'Street tech',
    solargarden: 'Solar garden', greenhouse: 'Greenhouse', windvalley: 'Wind valley',
    rainbowpride: 'Rainbow pride', progresspride: 'Progress pride', transpride: 'Trans pride', bipride: 'Bi pride',
    lesbianpride: 'Lesbian pride',
    gaypride: 'Gay pride', panpride: 'Pan pride', nonbinarypride: 'Non-binary pride', acepride: 'Ace pride',
    aropride: 'Aro pride',
    genderfluidpride: 'Genderfluid pride', intersexpride: 'Intersex pride',
    furryfox: 'Furry fox', furrywolf: 'Furry wolf', furrypaws: 'Furry paws', femboy: 'Femboy', catboy: 'Catboy',
};

export const LOOK_NAMES = Object.fromEntries(Object.entries({...DOCK, ...DESKTOP}).map(([key, names]) =>
    [key, key === 'desktop-meter-look' ? names : {...names, ...THEME_NAMES}]));
