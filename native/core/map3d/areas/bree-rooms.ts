// What each room of Bree is, by its whole text and its terrain (notes/lab/key-bree.md).
// Keyed by the map file's own room number (extId in MapData), as bree-layout.ts: 66 of the 218 rooms have no number of MUME's.
// A player's home can be sold and written anew: its number stays, and what it is here; with another terrain it is taken for what that says (../areas.ts, mapOf).

/** What it is. */
export type BreeKind = 'gate' | 'outside' | 'highroad' | 'street' | 'lane' | 'alley' | 'square' | 'yard' | 'hill' | 'green' | 'water' | 'pier' | 'graves' | 'house' | 'smial' | 'hall' | 'tent' | 'inn' | 'stable' | 'shop' | 'workshop' | 'smithy' | 'office' | 'guild' | 'guard' | 'tower' | 'cell' | 'cellar' | 'crypt';
/** What one sees most of: the ground of a street, the walls of a house. */
export type BreeMade = 'stone' | 'timber' | 'brick' | 'gravel' | 'dirt' | 'clay' | 'sawdust' | 'grass' | 'earth' | 'water' | 'wool';
/** Its light: a street lamp, a hearth or furnace, torches or candles, windows by day, kept dark on purpose, or nothing told. */
export type BreeLight = 'lamp' | 'fire' | 'torch' | 'day' | 'dark' | '';
/** a: the text says it. b: read from name, contents or neighbours too. c: a guess. */
export type BreeSure = 'a' | 'b' | 'c';

export const BREE_ROOMS: ReadonlyMap<number, readonly [kind: BreeKind, made: BreeMade, light: BreeLight, sure: BreeSure]> = new Map([
  // gate: the two gates, inside
  [117071, ['gate', 'stone', 'lamp', 'a']], // East Gate of Bree
  [117094, ['gate', 'timber', 'lamp', 'a']], // West Gate of Bree
  // outside: the East Road outside the hedge
  [117064, ['outside', 'dirt', '', 'a']], // Old East Road
  [117065, ['outside', 'dirt', '', 'a']], // Old East Road
  [117066, ['outside', 'dirt', '', 'a']], // Bend in the Old East Road
  [117067, ['outside', 'dirt', '', 'a']], // Old East Road
  [117068, ['outside', 'dirt', '', 'a']], // Small Bridge over a Dike
  [117069, ['outside', 'dirt', '', 'a']], // Outside the East Gate of Bree
  [117070, ['outside', 'grass', '', 'a']], // Foot of Bree-hill
  [117095, ['outside', 'dirt', '', 'a']], // Outside the West Gate of Bree
  [117096, ['outside', 'dirt', '', 'b']], // Under a Large Hedge
  // highroad: the Old East Road through the town
  [117072, ['highroad', 'gravel', 'lamp', 'b']], // Old East Road
  [117073, ['highroad', 'gravel', '', 'b']], // Old East Road
  [117075, ['highroad', 'gravel', '', 'a']], // Old East Road
  [117076, ['highroad', 'gravel', '', 'a']], // Old East Road
  [117077, ['highroad', 'gravel', 'lamp', 'a']], // Old East Road
  [117088, ['highroad', 'stone', 'lamp', 'a']], // Old East Road
  [117089, ['highroad', 'stone', 'lamp', 'a']], // Old East Road
  [117090, ['highroad', 'stone', 'lamp', 'a']], // Old East Road
  [117091, ['highroad', 'stone', 'lamp', 'a']], // Old East Road
  [117092, ['highroad', 'stone', 'lamp', 'a']], // Old East Road
  [117093, ['highroad', 'stone', 'lamp', 'a']], // Old East Road
  // street: laid with stone or gravel
  [117081, ['street', 'stone', '', 'a']], // Cobble Street
  [117082, ['street', 'stone', '', 'a']], // Cobble Street
  [117086, ['street', 'stone', '', 'a']], // Sharp Bend in the Cobble Street
  [117617, ['street', 'gravel', '', 'a']], // Stone Road
  [117618, ['street', 'gravel', '', 'a']], // Stone Passage
  [117622, ['street', 'stone', '', 'a']], // Mason Road
  [117623, ['street', 'stone', '', 'a']], // Mason Road
  [117624, ['street', 'stone', '', 'a']], // Mason Road
  [117628, ['street', 'stone', '', 'a']], // Mason Road
  [117629, ['street', 'stone', '', 'a']], // Mason Road
  [117630, ['street', 'dirt', '', 'a']], // End of Mason Road
  [117631, ['street', 'stone', '', 'a']], // Mason Road
  [117632, ['street', 'stone', '', 'a']], // South Mason Road
  [117633, ['street', 'stone', '', 'a']], // South Mason Road
  [117634, ['street', 'stone', '', 'a']], // South Mason Road
  [117635, ['street', 'stone', '', 'a']], // South Mason Road
  [117667, ['street', 'stone', '', 'a']], // Entrance to the Westhill
  [117674, ['street', 'stone', '', 'a']], // Westhill Way
  [117675, ['street', 'stone', '', 'a']], // Westhill Way
  [117677, ['street', 'stone', '', 'b']], // Westhill Way
  [117678, ['street', 'stone', '', 'b']], // Westhill Way
  [117712, ['street', 'stone', '', 'a']], // Cobblestone Avenue
  [117721, ['street', 'brick', '', 'a']], // North Ridge Avenue
  [117723, ['street', 'gravel', '', 'b']], // Westhill Way
  [117724, ['street', 'stone', 'lamp', 'b']], // Intersection of Bluff Street and Westhill Way
  [117727, ['street', 'stone', '', 'c']], // Bluff Street
  // lane: soft: dirt, clay, white gravel, sawdust, grass
  [117083, ['lane', 'sawdust', '', 'a']], // Mill Road
  [117084, ['lane', 'sawdust', '', 'a']], // Mill Road
  [117085, ['lane', 'sawdust', '', 'a']], // Wide Part of Mill Road
  [117615, ['lane', 'sawdust', '', 'a']], // Mill Road
  [117636, ['lane', 'clay', '', 'a']], // Southwind Lane
  [117637, ['lane', 'clay', '', 'a']], // Southwind Lane
  [117638, ['lane', 'dirt', '', 'b']], // Southwind Lane
  [117663, ['lane', 'gravel', '', 'b']], // Hill Road
  [117664, ['lane', 'gravel', '', 'a']], // Hill Road
  [117665, ['lane', 'gravel', '', 'a']], // Hill Road
  [117666, ['lane', 'gravel', '', 'a']], // Hill Road Passage
  [117676, ['lane', 'dirt', '', 'b']], // Westhill Way
  [117679, ['lane', 'clay', '', 'c']], // Junction of Westhill Way and North Ridge Avenue
  [117707, ['lane', 'grass', '', 'a']], // Hummock Lane
  [117708, ['lane', 'gravel', '', 'a']], // Hummock Lane
  [117709, ['lane', 'gravel', '', 'a']], // Hummock Lane
  [117710, ['lane', 'dirt', '', 'a']], // Hummock Lane
  [117711, ['lane', 'clay', '', 'a']], // Oak Hill Road
  [117713, ['lane', 'gravel', '', 'a']], // Oak Hill Road
  [117714, ['lane', 'dirt', '', 'b']], // Oak Hill Road
  [117722, ['lane', 'clay', '', 'a']], // Westhill Way
  [117729, ['lane', 'dirt', '', 'a']], // Bluff Street
  // alley: narrow, between walls
  [117620, ['alley', 'dirt', '', 'a']], // Narrow Alley between Wooden Houses
  [117621, ['alley', 'brick', '', 'a']], // Wide Brick Alleyway
  [117725, ['alley', 'stone', '', 'b']], // Side Street
  [117726, ['alley', 'dirt', '', 'a']], // End of a Small Alley
  // square: open and laid
  [117074, ['square', 'gravel', 'lamp', 'a']], // Metalworker's Bend
  [117078, ['square', 'stone', 'lamp', 'a']], // Sign of the Prancing Pony Inn
  [117639, ['square', 'stone', '', 'a']], // Highbluff Plaza
  [117651, ['square', 'dirt', '', 'a']], // Metalworker's Square
  [117728, ['square', 'gravel', '', 'a']], // Western Square
  // yard: worked ground: guards, market, archery
  [117614, ['yard', 'dirt', '', 'a']], // Animal Market
  [117616, ['yard', 'grass', '', 'b']], // Archery Range
  [117619, ['yard', 'sawdust', '', 'a']], // At the Woodworkers' Cabins
  [117670, ['yard', 'grass', '', 'a']], // Training Grounds
  [117671, ['yard', 'timber', '', 'b']], // Quartermaster's Corner
  [117680, ['yard', 'stone', '', 'a']], // Training Yard
  [117698, ['yard', 'stone', '', 'b']], // Practice Yard
  // hill: the grassy Bree-hill, open
  [117640, ['hill', 'grass', '', 'a']], // Hilly Glade
  [117669, ['hill', 'grass', '', 'a']], // Bree-hill Park
  [117672, ['hill', 'grass', '', 'a']], // Bree-hill
  [117673, ['hill', 'grass', '', 'a']], // Hilly Playground
  // green: garden, park or grove
  [117087, ['green', 'grass', '', 'a']], // Tranquil Grassy Park
  [117656, ['green', 'grass', '', 'a']], // Spice Shop
  [117661, ['green', 'grass', '', 'a']], // Open Yard
  [117668, ['green', 'grass', '', 'a']], // Tranquil Garden
  [117717, ['green', 'grass', '', 'b']], // Small Courtyard
  [117719, ['green', 'grass', 'day', 'b']], // In Front of the Riding Maiden's Inn
  [119366, ['green', 'grass', '', 'a']], // Mahadewi's Garden
  [119752, ['green', 'grass', '', 'a']], // Shady Grove
  [120170, ['green', 'gravel', '', 'a']], // An Old Garden
  [122013, ['green', 'grass', '', 'b']], // Ivy-Covered Entrance
  [122014, ['green', 'grass', '', 'a']], // Open-Aired Garden
  // water: creek and ponds
  [117625, ['water', 'water', '', 'a']], // Slow Creek
  [117626, ['water', 'water', '', 'a']], // Placid Pond
  [117648, ['water', 'water', '', 'a']], // Small Pond
  [117730, ['water', 'water', '', 'a']], // Small Pond
  // pier: over the pond
  [117627, ['pier', 'timber', 'fire', 'a']], // Pier upon a Small Pond
  // graves
  [117686, ['graves', 'grass', 'torch', 'b']], // Well-tended City Cemetery
  // house: a home of men, or of anybody in a common house
  [117649, ['house', 'timber', 'dark', 'a']], // Bill Ferny's House
  [117660, ['house', 'timber', 'day', 'a']], // Dainty Home
  [117662, ['house', 'timber', '', 'b']], // Ranger's Retreat
  [117681, ['house', 'stone', 'torch', 'a']], // Shaded Stone Building
  [117684, ['house', 'timber', 'fire', 'a']], // Clint's Small House
  [117685, ['house', 'timber', 'torch', 'a']], // Poor House
  [117687, ['house', 'timber', 'torch', 'a']], // Seer's Lodging
  [117690, ['house', 'timber', 'fire', 'a']], // A Small House
  [117691, ['house', 'timber', 'day', 'a']], // Harry's Manor
  [117705, ['house', 'timber', 'fire', 'a']], // White Timber House
  [119385, ['house', 'timber', 'dark', 'a']], // Cebol's Shelter
  [119401, ['house', 'stone', 'day', 'b']], // Gilgamel's Sanctuary
  [119479, ['house', 'timber', 'dark', 'a']], // Scylhiun's Shelter
  [119720, ['house', 'timber', '', 'c']], // Simple Bedroom
  [119721, ['house', 'timber', '', 'c']], // Ashep's Study Room
  [119729, ['house', 'timber', 'day', 'b']], // Healer's Refuge
  [119730, ['house', 'timber', 'day', 'b']], // Xile's Sanctuary
  [119754, ['house', 'timber', '', 'a']], // Wrong-looking House
  [119755, ['house', 'stone', '', 'c']], // Theilthol's House
  [120171, ['house', 'timber', '', 'b']], // A Cluttered House
  [120172, ['house', 'stone', '', 'b']], // Entrance Hall
  [120173, ['house', 'stone', 'fire', 'b']], // Living Room
  [120174, ['house', 'timber', 'torch', 'b']], // The Training Room
  [120175, ['house', 'stone', 'day', 'b']], // The Kitchen
  [120176, ['house', 'timber', 'torch', 'b']], // Chazan's Sleeping Quarters
  [120177, ['house', 'timber', '', 'b']], // A Small Balcony
  [120218, ['house', 'timber', '', 'a']], // Aleallyra's Home
  [120219, ['house', 'timber', 'day', 'b']], // Plain House
  [120389, ['house', 'timber', 'fire', 'b']], // Lhu's Humble Home
  [120764, ['house', 'stone', 'fire', 'a']], // Harpstone Haven
  [120995, ['house', 'timber', '', 'b']], // Furnished Bedroom
  [121007, ['house', 'stone', 'fire', 'a']], // Karanli's Stone Cottage
  [121157, ['house', 'timber', '', 'a']], // Timber-framed Cottage
  [122023, ['house', 'stone', 'fire', 'a']], // Fain's Bedroom
  [122035, ['house', 'stone', 'torch', 'b']], // Cleric's Keep
  [122040, ['house', 'stone', 'fire', 'a']], // Tammi's Study
  [122270, ['house', 'stone', 'fire', 'a']], // Stone-wrought Dwelling
  // smial: dug into the hill
  [117659, ['smial', 'earth', '', 'a']], // Tidy Hobbit Hole
  [117692, ['smial', 'timber', 'torch', 'a']], // A Hillside Burrow
  [117696, ['smial', 'earth', 'fire', 'a']], // Secluded Hobbit Smial
  [117697, ['smial', 'earth', 'fire', 'a']], // Cosy Hobbit Hole
  [119462, ['smial', 'earth', 'fire', 'a']], // Sapo's Smial
  [122271, ['smial', 'earth', 'fire', 'a']], // Odrin's Delve
  // hall: a rich home
  [119365, ['hall', 'stone', 'torch', 'b']], // Elysian Sanctum
  [119367, ['hall', 'timber', 'torch', 'b']], // Telolet's War Room
  [119384, ['hall', 'stone', '', 'b']], // Sonlayr's Hall
  [119393, ['hall', 'timber', 'fire', 'b']], // Landing
  [119463, ['hall', 'stone', 'fire', 'a']], // Grand Hall of Eriador
  [119464, ['hall', 'stone', 'torch', 'b']], // Palatial Bedchamber
  [119723, ['hall', 'stone', 'fire', 'b']], // Mantra's Tiny Chamber
  [119731, ['hall', 'stone', 'torch', 'a']], // On a Descending Staircase
  [119753, ['hall', 'stone', 'torch', 'a']], // Dark Council Chamber of Dwarves
  [120744, ['hall', 'stone', '', 'b']], // Jelangkung's Hall
  [120765, ['hall', 'stone', '', 'b']], // Kuldesak's Hall
  [120766, ['hall', 'stone', 'day', 'a']], // Athena's Parthenon
  [120994, ['hall', 'timber', '', 'b']], // Small Theatre
  [122020, ['hall', 'stone', '', 'a']], // Stone-wrought Great Room
  // tent
  [117693, ['tent', 'wool', 'fire', 'a']], // Heavy Wool Marquee
  // inn: the Prancing Pony, the Clarkston, the Riding Maiden and two taverns in homes
  [117079, ['inn', 'timber', 'day', 'a']], // Prancing Pony Inn
  [117080, ['inn', 'timber', '', 'a']], // Lodging Foyer
  [117610, ['inn', 'timber', 'fire', 'a']], // The Prancing Pony Lounge
  [117611, ['inn', 'timber', 'fire', 'b']], // The Common Room
  [117612, ['inn', 'timber', 'fire', 'b']], // Game Room
  [117718, ['inn', 'timber', '', 'a']], // The Taphouse
  [117720, ['inn', 'timber', 'fire', 'a']], // The Riding Maiden's Inn
  [122022, ['inn', 'stone', 'fire', 'a']], // Dwarven Tavern
  [122027, ['inn', 'timber', 'fire', 'a']], // Clarkston Inn
  [122028, ['inn', 'timber', 'torch', 'a']], // Decorated Hallway
  [122029, ['inn', 'timber', 'fire', 'a']], // Stocked Kitchen
  [122030, ['inn', 'timber', 'day', 'b']], // Guts' Garrison
  [122031, ['inn', 'timber', 'torch', 'b']], // Ailwon's Haven
  [122032, ['inn', 'timber', 'day', 'b']], // Brogan's Rest
  [122034, ['inn', 'timber', '', 'b']], // Chef's Quarters
  [122036, ['inn', 'stone', '', 'b']], // Warrior's Hold
  // stable
  [117613, ['stable', 'timber', '', 'a']], // Towering Stable
  [119386, ['stable', 'timber', 'day', 'a']], // Clarkston Inn Stables
  // shop
  [117655, ['shop', 'timber', '', 'b']], // Rope Carver's Store
  [117657, ['shop', 'timber', '', 'b']], // Bazaar
  [117716, ['shop', 'timber', '', 'b']], // Curlybraid's Beauty Salon
  // workshop: mill, tanner, fletcher, bakery
  [117654, ['workshop', 'timber', '', 'b']], // Fletcher's Workshop
  [117658, ['workshop', 'timber', 'fire', 'a']], // Brightly Lit Bakery
  [117706, ['workshop', 'timber', '', 'a']], // Long Dusty Sawmill
  [120260, ['workshop', 'timber', '', 'a']], // Tanner's Workshop
  // smithy: forge, weapons, armour
  [117650, ['smithy', 'timber', '', 'b']], // Armour Shop
  [117652, ['smithy', 'stone', 'fire', 'a']], // Weapon Shop
  [117653, ['smithy', 'brick', 'fire', 'a']], // Metalworker's Forge
  // office
  [117682, ['office', 'timber', 'day', 'a']], // Bree Official Planning Office
  [117701, ['office', 'timber', 'day', 'a']], // Mayor's Front Office
  [117702, ['office', 'timber', 'torch', 'b']], // Mayor's Office
  // guild
  [117683, ['guild', 'timber', 'torch', 'a']], // Freebooters' Society
  [117688, ['guild', 'timber', 'lamp', 'a']], // Freebooters' Training Loft
  [117703, ['guild', 'timber', '', 'a']], // Woodsman's Roofed Yard
  // guard
  [117641, ['guard', 'timber', '', 'a']], // Guard Watering Hole
  [117642, ['guard', 'timber', 'fire', 'b']], // Mess Hall
  [117643, ['guard', 'stone', 'fire', 'b']], // Guards' Station
  [117699, ['guard', 'stone', 'fire', 'b']], // City Barracks
  [117700, ['guard', 'stone', 'day', 'b']], // Chief of Bree's Office
  // tower: by the east gate, and the sorcerer's
  [117644, ['tower', 'stone', '', 'a']], // Base of the Guard Tower
  [117645, ['tower', 'timber', '', 'a']], // Tower Administrative Office
  [117646, ['tower', 'timber', '', 'a']], // Tower Armament
  [117647, ['tower', 'stone', '', 'a']], // Top of a Guard Tower
  [117694, ['tower', 'stone', '', 'a']], // Sorcerer's Stone Tower
  [117695, ['tower', 'timber', '', 'a']], // Shielded Balcony
  // cell
  [119362, ['cell', 'stone', 'torch', 'a']], // Dimly Lit Cell
  // cellar: below a house
  [117689, ['cellar', 'stone', '', 'b']], // Gambling Basement
  [119394, ['cellar', 'stone', 'torch', 'b']], // Mieldor's Sanctuary
  [119732, ['cellar', 'stone', 'fire', 'a']], // Black Marble Cavern
  [122021, ['cellar', 'earth', '', 'a']], // Spacious Bedroom
  [122033, ['cellar', 'stone', 'torch', 'a']], // Dwarven Command Cave
  // crypt: under the cemetery
  [119391, ['crypt', 'stone', 'dark', 'a']], // Dimly Lit Stone Crypt
  [119392, ['crypt', 'stone', 'dark', 'a']], // Quiet Resting Place
]);
