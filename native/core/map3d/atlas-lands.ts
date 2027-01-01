// The lands of the map and how each of them looks: who builds there and with
// what, its rock, its woods, its ground, how much of it lies in ruins. Any
// style of drawing may read them; nothing is drawn here. After Tolkien's
// world and what MUME's own rooms say, in our own words.
//
// `areas` are the names MUME gives (GMCP `area`, the map's area field).
// `places` are names that are said only by who stands there, `heard` those that a
// description also says of a place a little way off. (No coordinates: maps differ.)
//
// A new land: a line in LANDS, its anchors in atlas-anchors.ts if its names do not carry it.

/** Who lives there and has built what stands. NONE: nobody does. */
export const FOLK = ['none', 'men', 'hobbits', 'elves', 'galadhrim', 'dwarves', 'northmen', 'dunlendings', 'dunedain', 'orcs', 'trolls', 'darkmen'] as const;
export type Folk = (typeof FOLK)[number];

export type Walls = 'none' | 'timber' | 'plaster' | 'fieldstone' | 'ashlar' | 'white stone' | 'hewn rock' | 'logs' | 'wattle' | 'turf' | 'living wood' | 'scrap';
export type Roofs = 'none' | 'thatch' | 'tile' | 'slate' | 'turf' | 'shingle' | 'leaf' | 'hide' | 'rock';
/** natural: as water left it; hewn: worked by dwarves; dug: scraped out by orcs and trolls; earth: soft, with roots. */
export type Caves = 'natural' | 'limestone' | 'hewn' | 'dug' | 'earth' | 'ice';
export type Woods = 'mixed' | 'broadleaf' | 'needles' | 'birch' | 'old' | 'dark' | 'ancient' | 'golden' | 'holly' | 'beech' | 'sparse';
export type Ground = 'meadow' | 'farmland' | 'downs' | 'heath' | 'dry grass' | 'prairie' | 'marsh' | 'stony' | 'moss' | 'needle litter' | 'snow' | 'sand' | 'blighted';

export interface Land {
  id: string;
  name: string;
  /** Who builds; `also`: who else has a house there. */
  folk: Folk;
  also?: Folk;
  walls: Walls;
  roof: Roofs;
  /** The rock's colour (0..1 each, as in daylight), and what its caves are like. */
  rock: readonly [number, number, number];
  caves: Caves;
  woods: Woods;
  ground: Ground;
  /** 0: kept well, 1: nothing but walls is left. */
  ruin: number;
  /** A light of its own that lies over it: colour, and how much (0..1). */
  light?: readonly [number, number, number, number];
  /** Its halls and caves are under a mountain, wherever they are drawn. */
  deep?: boolean;
  areas?: readonly string[];
  places?: readonly string[];
  heard?: readonly string[];
}

const GREY = [0.46, 0.45, 0.43] as const;
const DARK = [0.27, 0.26, 0.28] as const;
const CHALK = [0.74, 0.72, 0.65] as const;
const SAND = [0.56, 0.5, 0.4] as const;
const BLUE = [0.4, 0.44, 0.5] as const;
const RED = [0.5, 0.36, 0.3] as const;
const EARTH = [0.36, 0.28, 0.2] as const;
const PALE = [0.66, 0.66, 0.66] as const;

/** Where no land is known the ground says how it looks: one for each kind (`plainOf`). */
const PLAIN: readonly Land[] = [
  { id: 'plain', name: 'Open land', folk: 'men', walls: 'timber', roof: 'thatch', rock: GREY, caves: 'natural', woods: 'mixed', ground: 'meadow', ruin: 0.1 },
  { id: 'plain-wood', name: 'Woodland', folk: 'men', walls: 'logs', roof: 'shingle', rock: GREY, caves: 'earth', woods: 'mixed', ground: 'moss', ruin: 0.1 },
  { id: 'plain-hills', name: 'Hills', folk: 'men', walls: 'fieldstone', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'sparse', ground: 'heath', ruin: 0.1 },
  { id: 'plain-mountains', name: 'Mountains', folk: 'none', walls: 'fieldstone', roof: 'slate', rock: GREY, caves: 'natural', woods: 'needles', ground: 'stony', ruin: 0.2 },
];
export const PLAINS = PLAIN.length;

export const LANDS: readonly Land[] = [
  ...PLAIN,
  // ---- the west
  { id: 'aman', name: 'Aman', folk: 'elves', walls: 'white stone', roof: 'tile', rock: PALE, caves: 'natural', woods: 'birch', ground: 'sand', ruin: 0, light: [1, 0.93, 0.75, 0.3],
    places: ['Strands of Eldalie', 'Plains of Araman', 'Bay of Eldamar', 'Calacirya', 'Calacirian', 'Alqualonde', 'Avallone', 'Shipyards of the Teleri', 'Shores of Shadowmere', 'Wastes of Avathar', 'Cilyaluine', 'Tirion', 'Mindon', 'Halls of Awaiting', 'House of Finwe', 'Mansion of Olwe'] },
  { id: 'ainur', name: "The Ainur's garden", folk: 'none', walls: 'white stone', roof: 'tile', rock: PALE, caves: 'natural', woods: 'broadleaf', ground: 'meadow', ruin: 0,
    places: ['Garden of the Ainur', "The Shapers' Board", 'Idea Board', 'Bug Board', 'Western Zones', 'Testzone Central', "The Gods' Antechamber", 'Tpyo board', 'Building Archive', 'Orkish Roleplaying Board', "Free Peoples' Roleplaying Board", "Staer's Private Lab"] },
  { id: 'blue-mountains', name: 'The Blue Mountains', folk: 'dwarves', walls: 'hewn rock', roof: 'rock', rock: BLUE, caves: 'hewn', woods: 'needles', ground: 'stony', ruin: 0.1, deep: true, areas: ['the Blue Mountains'],
    places: ['Dum Khazdul', 'Gabil Felak', 'Kizdin Crafts', 'Felak Barazinkheled', 'Felak-Azan', 'Khazad-Gundu', 'Felak Baruk', 'Felak Mahal', 'Felak Uzbadul', 'Felak-Narag', "Theddin's Smithy", 'Blue Mountains', 'Dwarven Homes'], heard: ['Ered Luin', 'Blue Mountains'] },
  { id: 'lhun', name: 'The valley of the Lhûn', folk: 'men', also: 'dwarves', walls: 'timber', roof: 'thatch', rock: BLUE, caves: 'natural', woods: 'needles', ground: 'meadow', ruin: 0.2, areas: ['the Lhun Valley'],
    places: ['Nan Duin', 'Narbrethil Forest', 'Amon Othar', 'River Lhun'], heard: ['Nan Duin', 'Narbrethil Forest', 'River Lhun'] },
  { id: 'havens', name: 'The Grey Havens', folk: 'elves', walls: 'white stone', roof: 'slate', rock: PALE, caves: 'natural', woods: 'birch', ground: 'meadow', ruin: 0, light: [0.8, 0.88, 1, 0.12],
    places: ['Grey Havens', 'Mithlond', 'Harlond', 'Forlond', 'Valinor Street', 'Lhun Street', 'Gulf of Lhun', 'White Ship'], heard: ['Harlond', 'Forlond', 'Mithlond', 'Lhun Street'] },
  { id: 'tower-hills', name: 'The Tower Hills', folk: 'elves', also: 'men', walls: 'white stone', roof: 'slate', rock: CHALK, caves: 'natural', woods: 'birch', ground: 'downs', ruin: 0.1,
    places: ['Elostirion', 'Tower Hills', 'Emyn Beraid', 'Elven Village', 'Way Station'], heard: ['Emyn Beraid'] },
  // ---- the hobbits
  { id: 'far-downs', name: 'The Far Downs', folk: 'hobbits', also: 'men', walls: 'turf', roof: 'turf', rock: CHALK, caves: 'earth', woods: 'broadleaf', ground: 'downs', ruin: 0,
    places: ['Greenholm', 'Far Downs', 'White Downs', 'Emyn Uial'], heard: ['Greenholm', 'Far Downs', 'White Downs'] },
  { id: 'shire', name: 'The Shire', folk: 'hobbits', walls: 'turf', roof: 'turf', rock: SAND, caves: 'earth', woods: 'broadleaf', ground: 'farmland', ruin: 0, areas: ['the Shire'],
    places: ['Hobbiton', 'Bag End', 'Bywater', 'Tuckborough', 'Michel Delving', 'Great Smials', 'Little Delving', 'Waymeet', 'Tookbank', 'Woody End', 'Woodhall', 'Frogmorton', 'Frogmoton', 'Whitfurrows', 'Witfurrows', 'Stock', 'Stockbrook', 'Rushey', 'Marish', 'Dwaling', 'Scary', 'Bridgefields', 'Bagshot Row', 'Green Dragon', 'Ivy Bush', "Farmer Maggot's", "Maggot's Farm", 'Three-Farthing Stone', 'Farthing Lane', 'East Farthing', 'West Farthing', 'South Farthing', 'North Farthing'],
    heard: ['Hobbiton', 'Bywater', 'Tuckborough', 'Michel Delving', 'Little Delving', 'Waymeet', 'Tookbank', 'Woody End', 'Witfurrows', 'Rushey', 'Marish', 'Dwaling', 'Scary', 'Bridgefields', 'Stockbrook', 'Farthing Lane', 'East Farthing', 'Woodhall', 'Stock Road'] },
  { id: 'buckland', name: 'Buckland', folk: 'hobbits', walls: 'plaster', roof: 'thatch', rock: SAND, caves: 'earth', woods: 'broadleaf', ground: 'farmland', ruin: 0,
    places: ['Buckland', 'Brandy Hall', 'Bucklebury', 'Newbury', 'Standelf', 'Crickhollow', 'Haysend'], heard: ['Buckland', 'Bucklebury', 'Standelf', 'Brandybucks'] },
  // ---- Bree and what lies round it
  { id: 'old-forest', name: 'The Old Forest', folk: 'none', also: 'men', walls: 'fieldstone', roof: 'thatch', rock: EARTH, caves: 'earth', woods: 'old', ground: 'moss', ruin: 0.1, light: [0.6, 0.8, 0.5, 0.15], areas: ['the Old Forest'],
    places: ['The Old Forest', 'Old Forest', 'Withywindle', "Tom Bombadil's House", "Tom's House", 'Bonfire Glade'], heard: ['Withywindle', 'Goldberry'] },
  { id: 'barrow-downs', name: 'The Barrow-downs', folk: 'dunedain', walls: 'fieldstone', roof: 'turf', rock: CHALK, caves: 'earth', woods: 'sparse', ground: 'downs', ruin: 0.7, light: [0.75, 0.85, 0.85, 0.2], areas: ['the Barrow-downs'],
    places: ['Barrow-downs', 'Barrow-Downs', 'Barrow Downs', 'Field of Barrows', 'The Noble Room', 'The Catacombs', 'A Hobwill Room', 'The Cavetunnel', 'The Underground Beach'], heard: ['Barrow-Downs'] },
  { id: 'bree', name: 'Bree-land', folk: 'men', also: 'hobbits', walls: 'plaster', roof: 'tile', rock: SAND, caves: 'natural', woods: 'broadleaf', ground: 'farmland', ruin: 0, areas: ['Bree'],
    places: ['Bree', 'Prancing Pony', 'Staddle', 'Combe', 'Archet', 'Chetwood', 'Bree-hill', 'Westhill', 'Oak Hill', 'Southern Bluffs', 'Westhill Way'], heard: ['Staddle', 'Archet', 'Combe', 'Chetwood', 'Bree-hill', 'Westhill Way', 'Prancing Pony Inn'] },
  { id: 'south-downs', name: 'The South Downs', folk: 'men', walls: 'timber', roof: 'thatch', rock: CHALK, caves: 'natural', woods: 'sparse', ground: 'downs', ruin: 0.3,
    places: ['South Downs'], heard: ['South Downs'] },
  { id: 'midgewater', name: 'The Midgewater Marshes', folk: 'none', walls: 'logs', roof: 'thatch', rock: EARTH, caves: 'earth', woods: 'sparse', ground: 'marsh', ruin: 0.3, areas: ['the Midgewaters'],
    places: ['Midgewater', 'Midgewaters', 'Midgewater Marshes'], heard: ['Midgewater Marshes'] },
  { id: 'fornost', name: 'Fornost', folk: 'dunedain', also: 'men', walls: 'ashlar', roof: 'slate', rock: GREY, caves: 'natural', woods: 'mixed', ground: 'meadow', ruin: 0.6,
    places: ["Ruined King's Road", 'Arnor Lane', "Craftsmen's Alley", 'Guild Street', 'Fornost', 'Fornost Erain', 'Minas Brethil', "The King's Road", 'Norbury'], heard: ['Fornost Erain', 'Arnor Lane'] },
  { id: 'north-downs', name: 'The North Downs', folk: 'dunedain', also: 'men', walls: 'fieldstone', roof: 'thatch', rock: CHALK, caves: 'natural', woods: 'sparse', ground: 'downs', ruin: 0.5,
    places: ['North Downs', 'Greenway North'], heard: [] },
  { id: 'weathertop', name: 'The Weather Hills', folk: 'dunedain', walls: 'ashlar', roof: 'none', rock: GREY, caves: 'natural', woods: 'sparse', ground: 'heath', ruin: 0.9, areas: ['Weathertop'],
    places: ['Weathertop', 'Amon Sul', 'Weather Hills', 'Great Hall of Celepharn', 'Central Cardolan', 'Nen-i-Sul', 'Milkfall Edge'], heard: ['Weather Hills', 'Nen-i-Sul', 'Milkfall Edge'] },
  { id: 'lone-lands', name: 'The Lone-lands', folk: 'dunedain', also: 'hobbits', walls: 'fieldstone', roof: 'thatch', rock: GREY, caves: 'natural', woods: 'sparse', ground: 'heath', ruin: 0.8,
    places: ['Lone-lands', 'Stoor Village', 'Dunedain Trail'], heard: ['Lone-lands'] },
  // ---- the north-east
  { id: 'trollshaws', name: 'The Trollshaws', folk: 'dunedain', also: 'trolls', walls: 'fieldstone', roof: 'none', rock: GREY, caves: 'natural', woods: 'beech', ground: 'moss', ruin: 0.8, areas: ['the Trollshaws'],
    places: ['Trollshaws', 'Mitheithel', 'Last Bridge', 'Caravanserai'], heard: ['Trollshaws', 'Last Bridge', 'Cameth Brin'] },
  { id: 'warrens', name: 'The Troll Warrens', folk: 'trolls', walls: 'none', roof: 'none', rock: EARTH, caves: 'dug', woods: 'beech', ground: 'moss', ruin: 0.3, areas: ['the Troll Warrens'],
    places: ['Troll Burrow', 'Unfinished Troll Burrow', 'Troll Warrens'], heard: [] },
  { id: 'rivendell', name: 'Rivendell', folk: 'elves', walls: 'white stone', roof: 'shingle', rock: PALE, caves: 'natural', woods: 'birch', ground: 'meadow', ruin: 0, light: [1, 0.9, 0.7, 0.15], areas: ['Rivendell'],
    places: ['Rivendell', 'Imladris', 'Last Homely Home'], heard: ['Last Homely Home', 'Imladris'] },
  { id: 'ettenmoors', name: 'The Ettenmoors', folk: 'northmen', also: 'trolls', walls: 'fieldstone', roof: 'thatch', rock: DARK, caves: 'natural', woods: 'needles', ground: 'heath', ruin: 0.4, light: [0.7, 0.78, 0.85, 0.15], areas: ['the Ettenmoors'],
    places: ['Ettenmoors', 'Hillmen Village', 'Hillmen House', 'Path to Angmar', 'Troll Hole'], heard: [] },
  { id: 'angmar', name: 'The skirts of Angmar', deep: true, folk: 'darkmen', also: 'orcs', walls: 'ashlar', roof: 'slate', rock: DARK, caves: 'hewn', woods: 'needles', ground: 'blighted', ruin: 0.3, light: [0.55, 0.6, 0.75, 0.3],
    places: ['The Iron Gates', 'The Burning Stakes', 'The Black Throne', 'Gates to the Citadel', 'Inside a Towering Keep', 'Ceremonial Hall'] },
  { id: 'angle', name: 'The Angle and the Broken Road', folk: 'dunedain', walls: 'fieldstone', roof: 'none', rock: GREY, caves: 'natural', woods: 'mixed', ground: 'meadow', ruin: 0.8, areas: ['the Ancient Broken Road'],
    places: ['Ancient Broken Road', 'Abandoned Broken Road'], heard: [] },
  // ---- the Misty Mountains
  { id: 'misty-mountains', name: 'The Misty Mountains', folk: 'none', also: 'orcs', walls: 'fieldstone', roof: 'slate', rock: GREY, caves: 'natural', woods: 'needles', ground: 'stony', ruin: 0.4, light: [0.8, 0.88, 1, 0.12], deep: true, areas: ['the Misty Mountains'],
    places: ['High Pass', 'Misty Mountains'], heard: ['High Pass'] },
  { id: 'goblin-town', name: 'Goblin-town', folk: 'orcs', walls: 'scrap', roof: 'hide', rock: DARK, caves: 'dug', woods: 'needles', ground: 'stony', ruin: 0.3, light: [1, 0.5, 0.25, 0.2], deep: true, areas: ['Goblin-town'],
    places: ['Goblin-town', "Goblins' Pass", 'Great Goblin', 'The Kennels', 'Orc Living Area', 'The Burrow', 'Halls of the Morruhk'], heard: ['The Burrow'] },
  { id: 'redhorn-pass', name: 'The Redhorn pass', folk: 'none', walls: 'fieldstone', roof: 'none', rock: RED, caves: 'ice', woods: 'needles', ground: 'snow', ruin: 0.5, light: [0.85, 0.92, 1, 0.2], deep: true, areas: ['the Redhorn Pass'],
    places: ['Redhorn Pass', 'Caradhras'] },
  { id: 'moria', name: 'Moria', folk: 'dwarves', also: 'orcs', walls: 'hewn rock', roof: 'rock', rock: DARK, caves: 'hewn', woods: 'needles', ground: 'stony', ruin: 0.6, light: [1, 0.6, 0.35, 0.12], deep: true, areas: ['Moria'],
    places: ['Moria', 'Khazad-dum', "Durin's Way", "Mahal's Way", "Azaghal's Way", "Hwain's Way", "Fror's Avenue", "Durin's Bridge", 'Bronze Avenue', 'Copper Road', 'Endless Stair', "Durin's Chimney", 'Muranog', 'Chamber of Mazarbul', 'Obsidian Hall', 'Lore Stairs', "Mahal's Wells"],
    heard: ["Durin's Way", "Azaghal's Way", "Hwain's Way", 'Bronze Avenue', 'Copper Road', "Mahal's Wells", "Durin's Chimney", 'Zirakzigil'] },
  { id: 'dimrill-dale', name: 'The Dimrill Dale', folk: 'dwarves', walls: 'hewn rock', roof: 'none', rock: GREY, caves: 'natural', woods: 'needles', ground: 'stony', ruin: 0.6,
    places: ['Mirrormere', 'Dimrill Dale', 'Dimrill Stair', 'Azanulbizar', 'Silverlode'], heard: ['Dimrill Stair', 'Mirrormere'] },
  // ---- Hollin and the south road
  { id: 'eregion', name: 'Eregion', folk: 'elves', walls: 'ashlar', roof: 'none', rock: SAND, caves: 'natural', woods: 'holly', ground: 'meadow', ruin: 0.8, areas: ['Eregion'],
    places: ['Eregion', 'Hollin', 'Hollin Road', 'Holly Fields', 'Holly Covered Hills', 'Sirannon', 'Forglanduin', 'Road of the Smiths', 'Ancient Stone Walkway'], heard: ['Hollin Road', 'Hollin Hills', 'Sir Lantalaith', 'Estelin'] },
  { id: 'ost-in-edhil', name: 'Ost-in-Edhil', folk: 'elves', walls: 'white stone', roof: 'none', rock: PALE, caves: 'hewn', woods: 'holly', ground: 'meadow', ruin: 0.9, areas: ['Ost-in-Edhil'],
    places: ['Ost-in-Edhil'] },
  { id: 'swanfleet', name: 'The Swanfleet', folk: 'none', walls: 'logs', roof: 'thatch', rock: GREY, caves: 'natural', woods: 'sparse', ground: 'marsh', ruin: 0.3, areas: ['the Swanfleet'],
    places: ['Swanfleet', 'Nin-in-Eilph'] },
  { id: 'tharbad', name: 'Tharbad', folk: 'men', also: 'dunedain', walls: 'ashlar', roof: 'slate', rock: GREY, caves: 'natural', woods: 'sparse', ground: 'dry grass', ruin: 0.7, areas: ['Tharbad'],
    places: ['Tharbad', 'Old Tower Street'], heard: ['Old Tower Street'] },
  { id: 'minhiriath', name: 'Minhiriath', folk: 'men', also: 'dunedain', walls: 'timber', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'sparse', ground: 'dry grass', ruin: 0.6,
    places: ['Nen Kalthar', 'Minhiriath', 'Lond Daer'], heard: ['Nen Kalthar', 'Minhiriath'] },
  { id: 'enedwaith', name: 'Enedwaith', folk: 'dunlendings', also: 'dunedain', walls: 'wattle', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'mixed', ground: 'dry grass', ruin: 0.5,
    places: ['Enedwaith'], heard: [] },
  { id: 'dunland', name: 'Dunland', folk: 'dunlendings', walls: 'wattle', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'needles', ground: 'downs', ruin: 0.1,
    places: ['Dunland', 'Dunland Trail', 'Dunland Plains', 'Dunland Flats', 'Dunlending Trail', 'Dunlending Hut', 'Dunlending Settlement', 'Dobac Hold', 'Dunlending Hunting Camp', 'Hills of Dunland'], heard: ['Dunlendings'] },
  { id: 'isen', name: 'The Gap of Rohan', folk: 'northmen', also: 'dunlendings', walls: 'timber', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'sparse', ground: 'prairie', ruin: 0.1,
    places: ['River Isen', 'Great South Road', 'Trail to the West-march', 'The West Road', 'Fording the Isen', 'Fords of Isen', 'Gap of Rohan'], heard: ['Gap of Rohan', 'Dol Baran', 'Sir Angren', 'Fords of Isen'] },
  { id: 'isengard', name: "Isengard's skirts", folk: 'dunedain', also: 'orcs', walls: 'ashlar', roof: 'slate', rock: DARK, caves: 'hewn', woods: 'sparse', ground: 'stony', ruin: 0.2,
    places: ['Road to Isengard', 'Nan Curunir', 'Isengard'], heard: ['Nan Curunir', 'Orthanc'] },
  { id: 'rohan', name: 'The plains of Rohan', folk: 'northmen', walls: 'timber', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'sparse', ground: 'prairie', ruin: 0,
    places: ['Westfold', 'Westemnet'], heard: ['Westfold Vale'] },
  { id: 'fangorn', name: 'Fangorn', folk: 'none', walls: 'living wood', roof: 'leaf', rock: GREY, caves: 'natural', woods: 'ancient', ground: 'moss', ruin: 0, light: [0.62, 0.8, 0.5, 0.2],
    places: ['Fangorn', 'Fangorn Forest', 'Entwash', 'River Entwash', 'Wellinghall', 'Derndingle', 'Watchful Forest'], heard: ['Entwash', 'Fangorn Forest'] },
  // ---- the Anduin
  { id: 'lorien', name: 'Lórien', folk: 'galadhrim', walls: 'living wood', roof: 'leaf', rock: PALE, caves: 'natural', woods: 'golden', ground: 'meadow', ruin: 0, light: [1, 0.88, 0.5, 0.3],
    places: ['Golden Wood', 'Golden Woods', 'Golden Forest', 'Light Golden Forest', 'Lothlorien', 'Lorien', 'Caras Galadhon', 'Galadhrim', 'Mallorn Forest', 'Cerin Amroth', 'Crown Talan', 'Nimrodel', 'Celebrant', 'Border Stream'], heard: ['Caras Galadhon', 'Naith', 'Nimrodel', 'Galadhrim'] },
  { id: 'wold', name: 'The Field of Celebrant', folk: 'none', also: 'northmen', walls: 'logs', roof: 'thatch', rock: SAND, caves: 'natural', woods: 'sparse', ground: 'prairie', ruin: 0.3,
    places: ['Golden Prairie', 'Limlight', 'Prairie near the Forest', 'Field of Celebrant', 'The Wold', 'Etched Trail'], heard: ['Limlight'] },
  { id: 'gladden', name: 'The Gladden Fields', folk: 'none', also: 'hobbits', walls: 'logs', roof: 'thatch', rock: EARTH, caves: 'earth', woods: 'sparse', ground: 'marsh', ruin: 0.3, areas: ['the Gladden Fields'],
    places: ['Gladden', 'Gladden Fields', 'Gladden River'], heard: ['Gladden Fields', 'Gladden River'] },
  { id: 'anduin', name: 'The Vale of Anduin', folk: 'northmen', walls: 'logs', roof: 'thatch', rock: GREY, caves: 'natural', woods: 'mixed', ground: 'meadow', ruin: 0.2, areas: ['the Northern Anduin Vale', 'the Central Anduin Vale'],
    places: ['Vale of Anduin', 'Anduin Vale', 'Old Dwarven Road', 'Log Jam in the Anduin River'], heard: [] },
  { id: 'beorn', name: "Beorn's land", folk: 'northmen', walls: 'logs', roof: 'thatch', rock: GREY, caves: 'natural', woods: 'broadleaf', ground: 'meadow', ruin: 0,
    places: ['Beorn', "Beorn's", 'Carrock', 'Honburg', 'Ingrove', 'Honey Village', 'Beornings'], heard: ['Beorning', 'Honburg'] },
  // ---- Mirkwood
  { id: 'mirkwood', name: 'Mirkwood', folk: 'none', also: 'northmen', walls: 'logs', roof: 'shingle', rock: DARK, caves: 'earth', woods: 'dark', ground: 'needle litter', ruin: 0.3, light: [0.45, 0.6, 0.5, 0.35],
    places: ['Mirkwood', 'Mirkwood Forest', 'Old Forest Road', 'Old Forest Trail', 'Mirkwood Morass', 'Stygian Depths of Mirkwood', 'Depths of Mirkwood'], heard: ['Old Forest Road', 'Mirkwood Forest'] },
  { id: 'emyn-nu-fuin', name: 'The mountains of Mirkwood', folk: 'none', also: 'orcs', walls: 'scrap', roof: 'hide', rock: DARK, caves: 'natural', woods: 'dark', ground: 'stony', ruin: 0.4, light: [0.45, 0.55, 0.55, 0.3],
    places: ['Emyn-nu-Fuin', 'Shadowed Crags', 'Misty Swamp', 'Fir-Clad Plateau', 'Blackened Outpost', 'Nether Route'], heard: ['Emyn-nu-Fuin', 'Mountains of Mirkwood'] },
  { id: 'dol-guldur', name: 'Dol Guldur', folk: 'orcs', also: 'darkmen', walls: 'scrap', roof: 'hide', rock: DARK, caves: 'dug', woods: 'dark', ground: 'blighted', ruin: 0.4, light: [0.5, 0.5, 0.65, 0.4], areas: ['Southern Mirkwood', 'Dol Guldur'],
    places: ['Road to Dol Guldur', 'Dol Guldur', 'Trail of Shadows', 'Tenebrous Forest', 'Black Hills', 'Morgundul', 'Trail in the Camp'], heard: ['Dol Guldur'] },
];

/** Areas that MUME names and that lie in many lands: roads. They say nothing of the land. */
export const ROADS = ['the Old East Road', 'the Road to Tharbad'] as const;
