// What each room of Rivendell is, read from its whole text and its terrain in public/map/arda.mm2: [room, what, sure].
// `room` is the map file's own room number (`extId` in MapData), not MUME's. `sure`: 1 the text says it, 0 the likeliest of two (why:
// native/notes/lab/key-rivendell.md). The list is also which rooms the place has.

export type RivendellRoom =
  /** The Bruinen, its tributary, the way through the water. */
  | 'water'
  /** The trails and ledges of the valley's sides, bare rock and gravel. */
  | 'path'
  /** Under the pines and the old trees. */
  | 'pines'
  /** The vineyards and the path through them. */
  | 'vines'
  /** Fields, the lawn of the horses, the way to them. */
  | 'field'
  /** Gardens under the open sky: beds, hedges, statues, paths between flowers. */
  | 'garden'
  /** A bridge or a raised way. */
  | 'bridge'
  /** The paved court of the house, its fountain and stalls. */
  | 'court'
  /** Balconies, terraces, ledges and piers: white stone or boards, a rail, the river below. */
  | 'terrace'
  /** Within Elrond's house, its halls, guilds, shops and guest rooms. */
  | 'house'
  /** A home of stone, marble or plaster. */
  | 'stone'
  /** A home of wood, on the ground. */
  | 'wood'
  /** A home grown of vines, roots or a hollow tree. */
  | 'green'
  /** Open on the boughs of the great oak and the beech, and at their feet. */
  | 'bough'
  /** A house up in a tree. */
  | 'treehouse'
  /** Cut into the rock or under the ground. */
  | 'rock'
  /** A room without name or text. */
  | 'unknown';

export const ROOMS: readonly (readonly [room: number, what: RivendellRoom, sure: 0 | 1])[] = [
  // water: the Bruinen, its tributary, the way through the water
  [7987, 'water', 1], [7988, 'water', 1], [8030, 'water', 1], [20660, 'water', 1], [103423, 'water', 0], [113503, 'water', 1],
  // path: the trails and ledges of the valley's sides, bare rock and gravel
  [7993, 'path', 0], [7994, 'path', 1], [7995, 'path', 1], [7996, 'path', 1], [7997, 'path', 1], [7998, 'path', 1], [7999, 'path', 1],
  [8000, 'path', 1], [8001, 'path', 1], [8026, 'path', 1], [8027, 'path', 1], [8028, 'path', 1], [8029, 'path', 1], [17785, 'path', 1],
  [17786, 'path', 1],
  // pines: under the pines and the old trees
  [8002, 'pines', 1], [8003, 'pines', 1], [8036, 'pines', 0], [8044, 'pines', 1], [101329, 'pines', 1], [120273, 'pines', 1],
  // vines: the vineyards and the path through them
  [8020, 'vines', 1], [101330, 'vines', 1], [101331, 'vines', 1], [101332, 'vines', 1], [101333, 'vines', 1], [101334, 'vines', 1], [101335, 'vines', 1],
  // field: fields, the lawn of the horses, the way to them
  [8021, 'field', 1], [8033, 'field', 1], [8034, 'field', 1], [8045, 'field', 1], [96836, 'field', 1],
  // garden: gardens under the open sky: beds, hedges, statues, paths between flowers
  [96873, 'garden', 1], [99000, 'garden', 1], [104152, 'garden', 1], [104154, 'garden', 1], [104155, 'garden', 1], [105081, 'garden', 1], [105221, 'garden', 1],
  [105223, 'garden', 1], [105226, 'garden', 1], [105227, 'garden', 1], [110067, 'garden', 0], [111189, 'garden', 1], [111191, 'garden', 0], [111192, 'garden', 1],
  [111193, 'garden', 1], [111195, 'garden', 1], [111196, 'garden', 1], [113457, 'garden', 1], [113458, 'garden', 1], [114374, 'garden', 1], [115658, 'garden', 0],
  // bridge: a bridge or a raised way
  [8035, 'bridge', 1], [105212, 'bridge', 1], [105220, 'bridge', 1], [105228, 'bridge', 1], [105229, 'bridge', 1], [111186, 'bridge', 1],
  // court: the paved court of the house, its fountain and stalls
  [8004, 'court', 1], [8005, 'court', 1], [8006, 'court', 1], [8007, 'court', 1], [8010, 'court', 1], [8013, 'court', 1], [8014, 'court', 1],
  [8037, 'court', 0], [8043, 'court', 0], [96845, 'court', 0], [114372, 'court', 1], [114373, 'court', 1],
  // terrace: balconies, terraces, ledges and piers: white stone or boards, a rail, the river below
  [7989, 'terrace', 1], [8062, 'terrace', 1], [8066, 'terrace', 0], [18141, 'terrace', 1], [18142, 'terrace', 1], [18143, 'terrace', 1], [18144, 'terrace', 1],
  [18145, 'terrace', 1], [18146, 'terrace', 1], [18147, 'terrace', 1], [97485, 'terrace', 1], [104122, 'terrace', 1], [104123, 'terrace', 1], [104131, 'terrace', 1],
  [104156, 'terrace', 1], [105219, 'terrace', 1], [105222, 'terrace', 0], [105225, 'terrace', 0], [110070, 'terrace', 1], [110119, 'terrace', 0], [111185, 'terrace', 1],
  [111187, 'terrace', 1], [111188, 'terrace', 1], [111190, 'terrace', 1], [111194, 'terrace', 1], [113467, 'terrace', 1], [115013, 'terrace', 1], [119443, 'terrace', 1],
  // house: within Elrond's house, its halls, guilds, shops and guest rooms
  [7990, 'house', 1], [7991, 'house', 1], [7992, 'house', 1], [8011, 'house', 1], [8012, 'house', 1], [8015, 'house', 1], [8038, 'house', 1],
  [8039, 'house', 1], [8040, 'house', 1], [8042, 'house', 1], [8046, 'house', 1], [8047, 'house', 1], [8048, 'house', 1], [8050, 'house', 1],
  [8051, 'house', 1], [8052, 'house', 1], [8053, 'house', 1], [8055, 'house', 1], [8056, 'house', 1], [8057, 'house', 1], [8058, 'house', 1],
  [8059, 'house', 1], [8060, 'house', 1], [8061, 'house', 1], [8073, 'house', 1], [17943, 'house', 1], [17944, 'house', 1], [17945, 'house', 1],
  [18150, 'house', 0], [18151, 'house', 0], [95139, 'house', 1], [95142, 'house', 0], [95771, 'house', 1], [96867, 'house', 0], [97059, 'house', 1],
  [97060, 'house', 1], [97061, 'house', 1], [97482, 'house', 0], [97483, 'house', 1], [97487, 'house', 1], [97488, 'house', 1], [97489, 'house', 0],
  [103174, 'house', 1], [103175, 'house', 1], [103176, 'house', 1], [103727, 'house', 1], [105224, 'house', 1], [111247, 'house', 1], [114395, 'house', 1],
  [114396, 'house', 1], [115621, 'house', 1], [119837, 'house', 0], [119852, 'house', 0],
  // stone: a home of stone, marble or plaster
  [8031, 'stone', 1], [8032, 'stone', 1], [8071, 'stone', 1], [8072, 'stone', 0], [8074, 'stone', 0], [17950, 'stone', 1], [96871, 'stone', 1],
  [96872, 'stone', 1], [96874, 'stone', 1], [97460, 'stone', 0], [97481, 'stone', 1], [103023, 'stone', 1], [103024, 'stone', 0], [103162, 'stone', 1],
  [103306, 'stone', 1], [103418, 'stone', 0], [103759, 'stone', 1], [103760, 'stone', 1], [104096, 'stone', 1], [105082, 'stone', 1], [105083, 'stone', 0],
  [105142, 'stone', 1], [110065, 'stone', 0], [110066, 'stone', 0], [110068, 'stone', 1], [110069, 'stone', 1], [110118, 'stone', 1], [110125, 'stone', 1],
  [110148, 'stone', 1], [113475, 'stone', 0], [113477, 'stone', 0], [114375, 'stone', 0], [115011, 'stone', 1], [115012, 'stone', 0], [115659, 'stone', 0],
  [119838, 'stone', 0], [119839, 'stone', 0], [119843, 'stone', 1], [119851, 'stone', 0], [119853, 'stone', 1], [122038, 'stone', 1], [122039, 'stone', 0],
  // wood: a home of wood, on the ground
  [8022, 'wood', 0], [8054, 'wood', 0], [8063, 'wood', 0], [8064, 'wood', 0], [8065, 'wood', 0], [8067, 'wood', 0], [8068, 'wood', 0],
  [8069, 'wood', 0], [8070, 'wood', 0], [17892, 'wood', 1], [17893, 'wood', 0], [17894, 'wood', 0], [17951, 'wood', 0], [17952, 'wood', 0],
  [18155, 'wood', 1], [95144, 'wood', 1], [95145, 'wood', 1], [95149, 'wood', 1], [95772, 'wood', 1], [96846, 'wood', 1], [97480, 'wood', 0],
  [97484, 'wood', 1], [97486, 'wood', 1], [98947, 'wood', 0], [98948, 'wood', 1], [98949, 'wood', 0], [99001, 'wood', 0], [99002, 'wood', 0],
  [103026, 'wood', 1], [103028, 'wood', 0], [103307, 'wood', 1], [103419, 'wood', 0], [103424, 'wood', 1], [103761, 'wood', 0], [103763, 'wood', 0],
  [104097, 'wood', 1], [104099, 'wood', 1], [105143, 'wood', 0], [105252, 'wood', 0], [109998, 'wood', 0], [109999, 'wood', 0], [110000, 'wood', 1],
  [110001, 'wood', 1], [110004, 'wood', 1], [110120, 'wood', 1], [110126, 'wood', 0], [111198, 'wood', 1], [113409, 'wood', 1], [113410, 'wood', 1],
  [113476, 'wood', 0], [113478, 'wood', 0], [114402, 'wood', 0], [115014, 'wood', 0], [115387, 'wood', 0], [119444, 'wood', 1], [119836, 'wood', 1],
  [119848, 'wood', 0], [119849, 'wood', 0], [120262, 'wood', 1],
  // green: a home grown of vines, roots or a hollow tree
  [103027, 'green', 0], [103417, 'green', 1], [104098, 'green', 1], [110002, 'green', 1], [110005, 'green', 1], [110124, 'green', 1], [110154, 'green', 1],
  [110728, 'green', 1], [111197, 'green', 1], [114376, 'green', 0], [114377, 'green', 1], [115199, 'green', 1], [119846, 'green', 1], [119847, 'green', 1],
  [119850, 'green', 1],
  // bough: open on the boughs of the great oak and the beech, and at their feet
  [113456, 'bough', 1], [113466, 'bough', 1], [113479, 'bough', 1], [113480, 'bough', 1], [113481, 'bough', 1], [113482, 'bough', 1], [113483, 'bough', 1],
  [113484, 'bough', 1], [113485, 'bough', 1], [113486, 'bough', 1], [113488, 'bough', 1], [113489, 'bough', 1], [113497, 'bough', 1], [113498, 'bough', 1],
  [113499, 'bough', 1], [113500, 'bough', 1], [113501, 'bough', 1], [113502, 'bough', 1],
  // treehouse: a house up in a tree
  [103025, 'treehouse', 1], [103425, 'treehouse', 1], [105144, 'treehouse', 1], [105253, 'treehouse', 1], [113411, 'treehouse', 1], [113525, 'treehouse', 1], [115200, 'treehouse', 0],
  [116465, 'treehouse', 1], [116467, 'treehouse', 0], [116487, 'treehouse', 1], [116489, 'treehouse', 0], [116490, 'treehouse', 0], [116491, 'treehouse', 0], [116577, 'treehouse', 0],
  [119743, 'treehouse', 1], [119744, 'treehouse', 0], [119745, 'treehouse', 0], [119840, 'treehouse', 0], [119841, 'treehouse', 0], [119842, 'treehouse', 1], [120181, 'treehouse', 1],
  [120208, 'treehouse', 1], [120269, 'treehouse', 1], [120270, 'treehouse', 1], [120936, 'treehouse', 0], [120937, 'treehouse', 0], [120938, 'treehouse', 0], [121008, 'treehouse', 0],
  [122037, 'treehouse', 0], [122259, 'treehouse', 0],
  // rock: cut into the rock or under the ground
  [96837, 'rock', 1], [96849, 'rock', 1], [103420, 'rock', 1], [103421, 'rock', 1], [103422, 'rock', 1], [116488, 'rock', 1], [119764, 'rock', 1],
  // unknown: a room without name or text
  [120984, 'unknown', 1],
];
