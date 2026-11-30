// The stones' own icons (stage 77 H8, ADR 0166 addendum 34): the owner's
// picks of `notes/research/stone-icons/picks.md` (rounds 1–2), and Claude's
// of `picks3.md` (round 3, the spells and charmies of stage 86), taken from
// the round pages exactly (`round1.html`–`round3.html`: the same 24 × 24
// view box, one path `d`, drawn as a stroke like the rest of `icons.ts`).
//
//   STONE_ICONS       the picked paths that are not already in `icons.ts`
//   AFFECT_STONE      a buff or debuff affect (the table's name) → its pick
//   HERB_STONE        a herblore (the catalogue key) → its pick, every phase
//   FLAG_STONE        a GMCP flag that is a stone → its pick
//   GENERIC_STONE     the generic icon of each group, for the rest
//   SPELL_STONE       a spell, active or stored (one icon) → its pick (round 3)
//   CHARM_STONE       a known charmie → its pick (round 3)
//   GENERIC_SPELL_STONE   the generics of spells, stored spells, charmies
//   affectStoneIcon, herbStoneIcon, flagStoneIcon,
//   spellStoneIcon, charmStoneIcon   the lookups
//
// A pick marked `confirmed: false` is an affect the app does not recognise
// yet (picks.md, "Not recognised yet"): it keeps its group's generic icon
// until the owner has seen it in the game. Turning one on is deleting its
// `confirmed: false`.
//
// The icon is chosen when a stone or a Spells item is built; the lookups
// are a record read (and, for an affect, one memo per name), no per-tick
// work of their own.

import type { IconName } from './icons';

/** The picked paths not already in `icons.ts` (`st-<round page id>`). */
export const STONE_ICONS = {
  // ------------------------------------------------------------ buffs
  /** second wind 7: winded 1's gust, the arrow up, longer and further out. */
  'st-second-wind': 'M3 8h11a3 3 0 1 0-3-3 M3 12h6 M3 16h4 M19 21V9 M16 12l3-3 3 3',
  /** Orkish draught 6: a bottle tipped to drink, two drops. */
  'st-orkish-draught': 'M4.2 7.7L6.3 5.6L9.1 8.4L12.6 8.4L20.1 15.8L14.4 21.5L7.0 14.1L7.0 10.5z M4.5 10.5h.01 M3.5 14h.01',
  /** battle glory 1: a war horn. */
  'st-battle-glory': 'M3 19c6-1 10-5 12-15 M3 19c7 0 13-4 17-12 M15 4l5 3',
  /** miruvor 1: a cordial bottle with a star. */
  'st-miruvor': 'M10 3h4 M11 3v4c-3 1-5 3-5 7v5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-5c0-4-2-6-5-7V3 M12 12v5 M9.5 14.5h5',
  /** growth 2: a tree. */
  'st-growth': 'M12 21v-5 M12 3l6 8h-3l4 5H5l4-5H6z',
  /** comfortable 1: a campfire. */
  'st-comfortable': 'M5 20l14-3 M5 17l14 3 M12 15c-3 0-4-2-4-4 0-3 4-4 4-8 2 2 4 4 4 8 0 2-1 4-4 4z',
  /** very comfortable 2: an armchair with a star. */
  'st-very-comfortable': 'M6 12V8h8 M3 12h3v4h12v-4h3v7H3z M5 19v2 M19 19v2 M19 2.5v5 M16.5 5h5',
  /** anger 1: an angry face. */
  'st-anger': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M7 8l3 2 M17 8l-3 2 M8.5 16c2-2 5-2 7 0',
  /** shadow-link 3: two linked minds. */
  'st-shadow-link': 'M3 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M15 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M8.5 9c2 4 5 2 7 6',
  /** antidote 8: the poison flag's flask, struck through. */
  'st-antidote':
    'M9.5 3h5 M10.5 3v5.5L6 17a2.4 2.4 0 0 0 2.1 3.5h7.8A2.4 2.4 0 0 0 18 17l-4.5-8.5V3 M7.6 14h8.8 M11 17.2h.01 M13.5 16h.01 M3 3l18 18',
  /** spectral health 1: a heart and a wisp. */
  'st-spectral-health': 'M12 17s-7-4-7-9a3.5 3.5 0 0 1 7-1 3.5 3.5 0 0 1 7 1c0 5-7 9-7 9z M7 21c2-1 8-1 10 0',
  /** Blood of Sauron 1: the lidless eye. */
  'st-blood-of-sauron': 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M12 8c-1 2-1 6 0 8 1-2 1-6 0-8z',
  /** a pitch-black robe (pale tones) 1: a robe. */
  'st-robe-black': 'M9 3h6l1.5 4L20 21H4L7.5 7z M9 3c0 2 1.3 3 3 3s3-1 3-3',
  /** a pure white robe (pale tones) 1: a robe with a halo. */
  'st-robe-white': 'M9 3h6l1.5 4L20 21H4L7.5 7z M9 3c0 2 1.3 3 3 3s3-1 3-3 M9 1.8a3 1 0 1 0 6 0a3 1 0 1 0 -6 0',
  /** heightened senses 1: an ear. */
  'st-heightened-senses': 'M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0 M10 9a2 2 0 0 1 4 0',
  /** dark aura 1: an eclipse. */
  'st-dark-aura': 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0 M12 4a5 8 0 0 1 0 16',
  /** smothered 1: lungs. */
  'st-smothered': 'M12 4v7 M12 11c-1-1-2-1-3 0-2 1-4 4-4 7v1a2 2 0 0 0 3 1l4-2z M12 11c1-1 2-1 3 0 2 1 4 4 4 7v1a2 2 0 0 1-3 1l-4-2z',
  /** shadow-veil 4: a hood with eyes. */
  'st-shadow-veil': 'M4 21c0-9 3-17 8-17s8 8 8 17 M9 12h.01 M15 12h.01 M8 21h8',
  /** haste (active) 1: lightning. */
  'st-haste-active': 'M13 2L4 14h7l-1 8 9-12h-7z',
  /** bloodlust 1: fangs. */
  'st-bloodlust': 'M4 7c2 6 14 6 16 0 M8 9.5l1 4 1-3.5 M14 10.5l1 3.5 1-4',
  /** some pipe-weed 5: a long hobbit pipe. */
  'st-pipe-weed': 'M2 9c3 3 7 5 12 5 M14 9h5v4a3 3 0 0 1-3 3 2 2 0 0 1-2-2z M17 6c-1-1.5 1-2.5 0-4',
  /** potion 1: a round flask. */
  'st-potion': 'M10 2.5h4 M10.5 2.5v5a7 7 0 1 0 3 0v-5 M6 15h12',

  // ---------------------------------------------------------- debuffs
  /** winded 1: a broken gust, the arrow down. */
  'st-winded': 'M3 8h11a3 3 0 1 0-3-3 M3 12h6 M3 16h4 M17 11v10 M14 18l3 3 3-3',
  /** lethargy 2: a broken wand. */
  'st-lethargy': 'M4 20l8-8 M14 10l2-2 M17 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z',
  /** tiredness 3: a dumbbell, an arrow down. */
  'st-tiredness': 'M3 6v6 M6 4v10 M18 4v10 M21 6v6 M6 9h12 M12 15v6 M9 18l3 3 3-3',
  /** depression 2: a sad face. */
  'st-depression': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M8 16c2-2 6-2 8 0 M9 9.5h.01 M15 9.5h.01',
  /** haggardness 1: a dizzy spiral. */
  'st-haggardness': 'M12 11.5a1 1 0 0 1 1 1 2 2 0 0 1-2 2 3 3 0 0 1-3-3 4 4 0 0 1 4-4 5 5 0 0 1 5 5 6 6 0 0 1-6 6',
  /** heavy burden 1: a weight. */
  'st-heavy-burden': 'M9 7a3 3 0 0 1 6 0 M6 9h12l2 11H4z',
  /** chill touch 1: a snowflake. */
  'st-chill-touch': 'M12 2v20 M3.3 7l17.4 10 M3.3 17L20.7 7 M9 4l3 2 3-2 M9 20l3-2 3 2',
  /** torpor 1: a cloud over the mind. */
  'st-torpor': 'M6 10a3 3 0 0 1 1.5-5.6 4.5 4.5 0 0 1 8.5.6A2.5 2.5 0 0 1 18 10z M9 15a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M7 22a5 5 0 0 1 10 0',
  /** heightened senses (faded) 1: the ear, slashed. */
  'st-heightened-senses-faded': 'M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0 M10 9a2 2 0 0 1 4 0 M3 3l18 18',
  /** dark aura (faded) 1: a broken eclipse. */
  'st-dark-aura-faded': 'M12 4a8 8 0 0 1 8 8 M12 20a8 8 0 0 1-8-8 M12 4a5 8 0 0 1 0 16',
  /** dreaming 3: a closed eye. */
  'st-dreaming': 'M3 11c3 4 6 5 9 5s6-1 9-5 M6 15l-1 2 M12 16v3 M18 15l1 2',
  /** blindfolded 4: an eye under a band. */
  'st-blindfolded': 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M2 10h20 M2 14h20',
  /** haste (recovery) 1: broken lightning (also the Haste herblore, haste 6). */
  'st-haste-recovery': 'M13 2L6 12h5 M13 13h5l-8 9 1-6',
  /** panic 2: fleeing. */
  'st-panic': 'M10 4h.01 M11 8l3 5h-4l-2 7 M14 13l4 2 M11 8l-4 3H4 M19 5l1-2 M21 8h1',
  /** sunlight 1: the sun. */
  'st-sunlight':
    'M7.5 12a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0 M19.0 12.0L21.5 12.0 M16.9 16.9L18.7 18.7 M12.0 19.0L12.0 21.5 M7.1 16.9L5.3 18.7 M5.0 12.0L2.5 12.0 M7.1 7.1L5.3 5.3 M12.0 5.0L12.0 2.5 M16.9 7.1L18.7 5.3',
  /** unable to quit 4: power off, slashed. */
  'st-unable-to-quit': 'M12 3v8 M7 6a8 8 0 1 0 10 0 M3 3l18 18',
  /** unable to void 1: a vortex, slashed. */
  'st-unable-to-void': 'M12 11.5a1 1 0 0 1 1 1 2 2 0 0 1-2 2 3 3 0 0 1-3-3 4 4 0 0 1 4-4 5 5 0 0 1 5 5 6 6 0 0 1-6 6 M3 3l18 18',
  /** unable to sneak 2: a footprint, slashed. */
  'st-unable-to-sneak': 'M11 4c2.5 0 4 2.5 4 6s-1.5 5-4 5-4-1.5-4-5 1.5-6 4-6z M9 19h4 M3 3l18 18',

  // -------------------------------------------------------- herblores
  /** Healing 5: a cross in a circle. */
  'st-healing': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 8v8 M8 12h8',
  /** Travelling 4: a winged boot. */
  'st-travelling': 'M7 3h5v9l6.5 2.5a2 2 0 0 1 1.5 2V20H4v-5l3-2z M14 6h7 M14 9h5',
  /** Clearthought 6: a head with a star. */
  'st-clearthought':
    'M8.5 14a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0 M5.5 23c0-2.8 2.9-4.5 6.5-4.5s6.5 1.7 6.5 4.5 M12 1.2l1.06 2.74 2.74 1.06 -2.74 1.06 -1.06 2.74 -1.06 -2.74 -2.74 -1.06 2.74 -1.06z',
  /** Walking 1: a walker. */
  'st-walking': 'M13 4h.01 M12 8l-2 6 3 2v5 M10 14l-3 7 M12 8l4 3 M12 8l-4 2v3',
  /** Dark aura (herblore) 5: an eclipse, a leaf's vein. */
  'st-dark-aura-herb': 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0 M12 4a5 8 0 0 1 0 16 M8 16l8-8',
  /** Seeing 1: an eye with a glow. */
  'st-seeing': 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M12 1v2 M5 3l1.5 1.5 M19 3l-1.5 1.5',
  /** Shadows 6: a crescent. */
  'st-shadows': 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
  /** Skillful oil 1: an oil vial. */
  'st-skillful-oil': 'M9 3h6 M10 3v15a2 2 0 0 0 4 0V3 M10 12h4',
  /** Soothing draught 1: a honey pot. */
  'st-soothing-draught': 'M6 9h12v9a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z M5 6h14v3H5z M12 2v4',
  /** Strength 1: a flexed arm. */
  'st-strength': 'M4 19c0-6 3-11 6-14h3v3l-3 2c4-1 9 1 9 5 0 3-3 4-6 4z',
  /** Orc balm 4: putrid bubbles. */
  'st-orc-balm': 'M3 11h18a9 9 0 0 1-18 0z M8 7h.01 M12 5h.01 M16 7h.01',

  // ------------------------------------------------------------ flags
  /** snared 4: a lasso. */
  'st-snared': 'M4 8a8 4 0 1 0 16 0a8 4 0 1 0 -16 0 M8 11c-1 3-3 6-5 9',
  /** wound 4: a cut and a drop. */
  'st-wound': 'M3 9l8-6 M12 12c-2.5 3.5-4 5.5-4 7a4 4 0 0 0 8 0c0-1.5-1.5-3.5-4-7z',

  // ---------------------------------------------------------- generic
  /** The generic herblore, herblore 4: a flask and a leaf. */
  'st-generic-herb': 'M10 2.5h4 M10.5 2.5v5a7 7 0 1 0 3 0v-5 M9 16c0-2 2-4 6-4 0 3-2 4-6 4z',
  /** The generic flag, flag 4: a question mark (no flag reaches it today). */
  'st-generic-flag': 'M9 9a3 3 0 1 1 4 2.8c-1 .5-1 1.2-1 2.2 M12 18h.01',

  // ------------------------------------------- spells (stage 86, round 3)
  /** breath of briskness 1: fast-forward chevrons. */
  'st-sp-breath-of-briskness': 'M4 6l7 6-7 6 M13 6l7 6-7 6',
  /** shield 2: a shield with a spark. */
  'st-sp-shield': 'M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z M12 7.9L13.08 10.42L15.6 11.5L13.08 12.58L12 15.1L10.92 12.58L8.4 11.5L10.92 10.42z',
  /** armour 1: a wall of bricks. */
  'st-sp-armour': 'M3 5h18v14H3z M3 12h18 M9 5v7 M15 12v7',
  /** strength 3: an anvil. */
  'st-sp-strength': 'M3 6h15l3 2v1h-4c-1 2-3 3-5 3v4h3v4H7v-4h3v-4C7 12 4 10 3 6z',
  /** detect magic 1: a lens on a spark. */
  'st-sp-detect-magic':
    'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0 M15.3 15.3L20 20 M10.5 6.9L11.58 9.42L14.1 10.5L11.58 11.58L10.5 14.1L9.42 11.58L6.9 10.5L9.42 9.42z',
  /** bless 1: a star shining down. */
  'st-sp-bless': 'M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6z M7 18l-1 3 M12 18v3 M17 18l1 3',
  /** detect evil 2: an eye under horns. */
  'st-sp-detect-evil':
    'M3 15c3-4 6-5.5 9-5.5s6 1.5 9 5.5c-3 4-6 5.5-9 5.5s-6-1.5-9-5.5z M10 15a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M8 9.5C6 8 5.5 6 6 3.5 M16 9.5c2-1.5 2.5-3.5 2-6',
  /** sense life 1: a heartbeat. */
  'st-sp-sense-life': 'M2 12h5l2-6 4 12 2-6h7',
  /** shroud 1: bands of mist. */
  'st-sp-shroud': 'M4 6h11 M9 10h11 M4 14h11 M9 18h11',
  /** night vision 3: an owl's face. */
  'st-sp-night-vision':
    'M4.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0 M12.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0 M8 12h.01 M16 12h.01 M11 17l1 2 1-2 M5 5.5l3 3 M19 5.5l-3 3',
  /** protection from evil 4: a righteous sword. */
  'st-sp-protection-from-evil': 'M12 3v13 M8.5 16h7 M12 16v5 M6 6L4.5 4.5 M18 6l1.5-1.5 M4 11h2 M18 11h2',
  /** magic missile 1: a spark with a trail. */
  'st-sp-magic-missile': 'M16 4L17.2 6.8L20 8L17.2 9.2L16 12L14.8 9.2L12 8L14.8 6.8z M3 21l7-7 M3 15.5l4-4 M8.5 21l4-4',
  /** ventriloquate 1: a voice from over there. */
  'st-sp-ventriloquate': 'M8 4h13v9h-7l-4 4v-4H8z M3.5 19h.01 M5.5 15.5h.01',
  /** detect invisibility 4: a half-seen figure. */
  'st-sp-detect-invisibility': 'M9.5 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M6 20c0-4 2.5-7 6-7 M15 14h.01 M17 16.8h.01 M18 20h.01',
  /** create light 2: a candle. */
  'st-sp-create-light': 'M9 11h6v10H9z M12 11V9 M12 3c-1.5 2-2 3-2 4a2 2 0 0 0 4 0c0-1-.5-2-2-4z',
  /** locate magic 2: a map pin with a spark. */
  'st-sp-locate-magic':
    'M12 21.5s-6.5-5.7-6.5-11.5a6.5 6.5 0 0 1 13 0c0 5.8-6.5 11.5-6.5 11.5z M12 7L12.9 9.1L15 10L12.9 10.9L12 13L11.1 10.9L9 10L11.1 9.1z',
  /** burning hands 2: a flame in a cupped hand. */
  'st-sp-burning-hands': 'M3 14c2 4 5 6 9 6s7-2 9-6 M12 15.5c-2.5 0-3.5-1.5-3.5-3.5 0-2.5 3.5-3.5 3.5-7 2 2 3.5 3.5 3.5 7 0 2-1 3.5-3.5 3.5z',
  /** find the path 1: a signpost. */
  'st-sp-find-the-path': 'M12 3v18 M12 5h7l2 2.5-2 2.5h-7 M12 12H5l-2 2.5L5 17h7',
  /** locate 1: a crosshair. */
  'st-sp-locate':
    'M4.5 12a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0 -15 0 M12 2v3.5 M12 18.5V22 M2 12h3.5 M18.5 12H22 M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',
  /** call familiar 1: birds in flight. */
  'st-sp-call-familiar': 'M2 12c3.5-1.5 6.5-.5 9 3.5 2.5-4 5.5-5 9-3.5 M12 6c1.5-.7 3-.2 4 1.5 1-1.7 2.5-2.2 4-1.5',
  /** shocking grasp 4: a gripping hand, a bolt. */
  'st-sp-shocking-grasp': 'M17 4.5a8.5 8.5 0 1 0 0 15 M14 7l-3.5 5h4.5l-3.5 5',
  /** earthquake 2: a shaking mountain. */
  'st-sp-earthquake': 'M3 20l6-10 3 4 3-5 6 11z M1.5 9v4 M22.5 9v4',
  /** teleport 2: a figure dissolving. */
  'st-sp-teleport':
    'M6.8 6a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0 M4.5 18c0-3.2 2-5.5 4.5-5.5 M14 7h.01 M17 10h.01 M14.5 14h.01 M19 15h.01 M13 18.5h.01 M18 19.5h.01',
  /** block door 1: a barred door. */
  'st-sp-block-door': 'M6 3h12v18H6z M3 12h18',
  /** lightning bolt 1: a striking bolt. */
  'st-sp-lightning-bolt': 'M15 2L8 11h7l-7 11 M8 22v-5 M8 22l4-3',
  /** control weather 1: a sun behind a cloud. */
  'st-sp-control-weather':
    'M7 20h9a3.8 3.8 0 0 0 .5-7.6 5 5 0 0 0-9.4 1.5A3.1 3.1 0 0 0 7 20z M13 7.5a4 4 0 0 1 7 3.5 M16.5 2.5v1.5 M21.5 5.5l-1 1 M10.5 4.5l1 1',
  /** colour spray 2: a prism. */
  'st-sp-colour-spray': 'M12 4l7 13H5z M2 12l6.5-1 M15.5 10l6-3 M16.5 12h5.5 M17 14l5 3',
  /** locate life 4: a sweep finds a figure. */
  'st-sp-locate-life':
    'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 12l6.4-6.4 M6.6 13.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0 M5.8 18c0-1.6 1-2.4 2.2-2.4s2.2.8 2.2 2.4',
  /** call lightning 1: a cloud and its bolt. */
  'st-sp-call-lightning': 'M7 15h10a3.8 3.8 0 0 0 .6-7.6A5.3 5.3 0 0 0 7.2 6.5 4.3 4.3 0 0 0 7 15z M13 15l-3 4h4l-2 3',
  /** enchant 1: a sword with a spark. */
  'st-sp-enchant': 'M20 4L9.5 14.5 M7 12l5 5 M9.5 14.5L4 20 M18 13.5L19.05 15.95L21.5 17L19.05 18.05L18 20.5L16.95 18.05L14.5 17L16.95 15.95z',
  /** scry 1: a palantír. */
  'st-sp-scry': 'M5 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0 M7.5 16l-1.5 5h12l-1.5-5 M8.5 8a4 4 0 0 1 3-3',
  /** charm 2: puppet strings. */
  'st-sp-charm':
    'M4 3.5h16 M7 3.5v8 M17 3.5v8 M12 3.5v3 M10 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M8 18c0-3 1.8-5 4-5s4 2 4 5 M7 11.5l2 2.5 M17 11.5l-2 2.5',
  /** fireball 1: a ball of fire in flight. */
  'st-sp-fireball': 'M10 9a5 5 0 1 0 10 0a5 5 0 1 0 -10 0 M11 13.5c-3 2-5 5-6.5 8 M10 9.5c-3 1-5.5 2.5-7 4.5 M15.5 15c-1 3-3 5-5.5 6.5',
  /** dispel magic 1: a spark struck through. */
  'st-sp-dispel-magic': 'M12 4L14.4 9.6L20 12L14.4 14.4L12 20L9.6 14.4L4 12L9.6 9.6z M3 3l18 18',
  /** magic blast 3: a shockwave. */
  'st-sp-magic-blast':
    'M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M7.5 7.5a7 7 0 0 0 0 9 M16.5 7.5a7 7 0 0 1 0 9 M4.5 4a12 12 0 0 0 0 16 M19.5 4a12 12 0 0 1 0 16',
  /** watch room 2: a house with an eye. */
  'st-sp-watch-room': 'M3 11l9-7 9 7 M5 10v10h14V10 M8.5 15c1-1.5 2.2-2.2 3.5-2.2s2.5.7 3.5 2.2c-1 1.5-2.2 2.2-3.5 2.2s-2.5-.7-3.5-2.2z',
  /** silence 2: a speech bubble struck. */
  'st-sp-silence': 'M3 5h14v9H9l-4 4v-4H3z M3 3l18 18',
  /** identify 2: an i in a ring. */
  'st-sp-identify': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 11v6 M12 7.5v.01',
  /** portal 1: an oval gate. */
  'st-sp-portal': 'M5 12a7 9.5 0 1 0 14 0a7 9.5 0 1 0 -14 0 M8.5 12a3.5 6 0 1 0 7 0a3.5 6 0 1 0 -7 0',

  // ------------------------------------------------ charmies (round 3)
  /** enslaved shadow 1: a ghost. */
  'st-ch-enslaved-shadow': 'M6 21V10a6 6 0 0 1 12 0v11l-2-2-2 2-2-2-2 2-2-2z M10 10h.01 M14 10h.01',
  /** wood elf 1: a bow and arrow. */
  'st-ch-wood-elf': 'M6 3c8 3 8 15 0 18 M6 3v18 M3 12h16 M16 9l3 3-3 3',
  /** dreadful warg 1: a wolf's head. */
  'st-ch-dreadful-warg': 'M4 4l4 5h8l4-5v8l-3 5-5 4-5-4-3-5z M9 13h.01 M15 13h.01',
} as const;

export type StoneIconName = keyof typeof STONE_ICONS;

/** One stone's pick. */
export interface StonePick {
  icon: IconName;
  /** The round page's proposal (`<id>-<n>`), for the record. */
  pick: string;
  /** False: not recognised yet (picks.md); the group's generic icon until the owner has seen it. */
  confirmed?: false;
}

/** The generic icon of each group: buff 1, debuff 1, herblore 4, flag 4 (picks.md, "Generic"). */
export const GENERIC_STONE = {
  buff: 'buff',
  debuff: 'debuff',
  herb: 'st-generic-herb',
  flag: 'st-generic-flag',
} as const satisfies Record<string, IconName>;

/**
 * Every buff and debuff of the affect table (`src/timers/data/affects.ts`,
 * by its name in lower case) → its pick. The twins of the flags
 * (blindness, hunger, thirst) are one stone with the flag: its pick.
 */
export const AFFECT_STONE: Readonly<Record<string, StonePick>> = {
  // buffs
  'second wind': { icon: 'st-second-wind', pick: 'second-wind-7' },
  'orkish draught': { icon: 'st-orkish-draught', pick: 'orkish-draught-6' },
  'battle glory': { icon: 'st-battle-glory', pick: 'battle-glory-1' },
  miruvor: { icon: 'st-miruvor', pick: 'miruvor-1' },
  growth: { icon: 'st-growth', pick: 'growth-2' },
  comfortable: { icon: 'st-comfortable', pick: 'comfortable-1' },
  'very comfortable': { icon: 'st-very-comfortable', pick: 'very-comfortable-2' },
  anger: { icon: 'st-anger', pick: 'anger-1' },
  'shadow-link': { icon: 'st-shadow-link', pick: 'shadow-link-3' },
  antidote: { icon: 'st-antidote', pick: 'antidote-8' },
  'spectral health': { icon: 'st-spectral-health', pick: 'spectral-health-1' },
  'blood of sauron': { icon: 'st-blood-of-sauron', pick: 'blood-of-sauron-1' },
  'a pitch-black robe (pale tones)': { icon: 'st-robe-black', pick: 'robe-black-1' },
  'a pure white robe (pale tones)': { icon: 'st-robe-white', pick: 'robe-white-1' },
  'heightened senses': { icon: 'st-heightened-senses', pick: 'heightened-senses-1' },
  'dark aura': { icon: 'st-dark-aura', pick: 'dark-aura-1' },
  smothered: { icon: 'st-smothered', pick: 'smothered-1' },
  'shadow-veil': { icon: 'st-shadow-veil', pick: 'shadow-veil-4' },
  'haste (active)': { icon: 'st-haste-active', pick: 'haste-active-1' },
  bloodlust: { icon: 'st-bloodlust', pick: 'bloodlust-1' },
  'some pipe-weed': { icon: 'st-pipe-weed', pick: 'pipe-weed-5' },
  potion: { icon: 'st-potion', pick: 'potion-1' },
  // debuffs
  winded: { icon: 'st-winded', pick: 'winded-1' },
  blindness: { icon: 'blind', pick: 'blind-1' },
  lethargy: { icon: 'st-lethargy', pick: 'lethargy-2' },
  tiredness: { icon: 'st-tiredness', pick: 'tiredness-3' },
  depression: { icon: 'st-depression', pick: 'depression-2' },
  haggardness: { icon: 'st-haggardness', pick: 'haggardness-1' },
  hunger: { icon: 'hungry', pick: 'hungry-1' },
  thirst: { icon: 'thirsty', pick: 'thirsty-1' },
  'chill touch': { icon: 'st-chill-touch', pick: 'chill-touch-1' },
  'heavy burden': { icon: 'st-heavy-burden', pick: 'heavy-burden-1' },
  torpor: { icon: 'st-torpor', pick: 'torpor-1' },
  'heightened senses (faded)': { icon: 'st-heightened-senses-faded', pick: 'heightened-senses-faded-1' },
  'dark aura (faded)': { icon: 'st-dark-aura-faded', pick: 'dark-aura-faded-1' },
  dreaming: { icon: 'st-dreaming', pick: 'dreaming-3' },
  blindfolded: { icon: 'st-blindfolded', pick: 'blindfolded-4' },
  'haste (recovery)': { icon: 'st-haste-recovery', pick: 'haste-recovery-1' },
  sunlight: { icon: 'st-sunlight', pick: 'sunlight-1' },
  // Confirmed by the owner live (stage 77, "H9 test").
  'unable to quit': { icon: 'st-unable-to-quit', pick: 'unable-to-quit-4' },
  // Confirmed by the owner live (stage 77, closing test).
  panic: { icon: 'st-panic', pick: 'panic-2' },
  'unable to void': { icon: 'st-unable-to-void', pick: 'unable-to-void-1' },
  'unable to sneak': { icon: 'st-unable-to-sneak', pick: 'unable-to-sneak-2' },
};

/** Every herblore of the catalogue (`src/timers/data/herblores.ts`, by its key) → its pick, the same in every phase. */
export const HERB_STONE: Readonly<Record<string, StonePick>> = {
  Healing: { icon: 'st-healing', pick: 'healing-5' },
  Travelling: { icon: 'st-travelling', pick: 'travelling-4' },
  Clearthought: { icon: 'st-clearthought', pick: 'clearthought-6' },
  Walking: { icon: 'st-walking', pick: 'walking-1' },
  // haste 6: haste (recovery) 1's broken bolt, so the herblore and its after-effect belong together.
  Haste: { icon: 'st-haste-recovery', pick: 'haste-6' },
  DarkAura: { icon: 'st-dark-aura-herb', pick: 'dark-aura-herb-5' },
  Seeing: { icon: 'st-seeing', pick: 'seeing-1' },
  Shadows: { icon: 'st-shadows', pick: 'shadows-6' },
  SkillfulOil: { icon: 'st-skillful-oil', pick: 'skillful-oil-1' },
  SoothingDraught: { icon: 'st-soothing-draught', pick: 'soothing-draught-1' },
  Strength: { icon: 'st-strength', pick: 'strength-herb-1' },
  OrcBalm: { icon: 'st-orc-balm', pick: 'orc-balm-4' },
};

/** The GMCP flags that are stones (`STONE_FLAGS`) → their picks; and your sanctuary. */
export const FLAG_STONE: Readonly<Record<string, StonePick>> = {
  poison: { icon: 'poison', pick: 'poison-1' },
  blind: { icon: 'blind', pick: 'blind-1' },
  snared: { icon: 'st-snared', pick: 'snared-4' },
  wound: { icon: 'st-wound', pick: 'wound-4' },
  hungry: { icon: 'hungry', pick: 'hungry-1' },
  thirsty: { icon: 'thirsty', pick: 'thirsty-1' },
};

/** Your sanctuary, sanctuary 1: the Sanctuary group's figure (unchanged). */
export const SANCT_STONE: StonePick = { icon: 'sanct', pick: 'sanctuary-1' };

const usable = (p: StonePick | undefined): IconName | undefined => (p !== undefined && p.confirmed !== false ? p.icon : undefined);

/** Memo by the name as given, per group: a Spells item is built on every tick. */
const AFFECT_MEMO: Record<'buff' | 'debuff', Map<string, IconName>> = { buff: new Map(), debuff: new Map() };

/** A buff or debuff affect's icon: its pick, else (unknown, or not recognised yet) the group's generic. */
export function affectStoneIcon(name: string, group: 'buff' | 'debuff'): IconName {
  const memo = AFFECT_MEMO[group];
  let icon = memo.get(name);
  if (icon === undefined) {
    icon = usable(AFFECT_STONE[name.trim().toLowerCase()]) ?? GENERIC_STONE[group];
    memo.set(name, icon);
  }
  return icon;
}

const HERB_BY_LOWER: ReadonlyMap<string, StonePick> = new Map(Object.entries(HERB_STONE).map(([k, p]) => [k.toLowerCase(), p]));

/** A herblore's icon in every phase: its pick by the catalogue key, else the generic herblore. */
export function herbStoneIcon(key: string | undefined): IconName {
  if (key === undefined) return GENERIC_STONE.herb;
  return usable(HERB_STONE[key] ?? HERB_BY_LOWER.get(key.toLowerCase())) ?? GENERIC_STONE.herb;
}

/** A GMCP flag stone's icon: its pick, else the generic flag. */
export function flagStoneIcon(flag: string): IconName {
  return usable(FLAG_STONE[flag]) ?? GENERIC_STONE.flag;
}

/** The affects whose picks wait for the owner to see them in the game (`confirmed: false`). */
export function unconfirmedAffects(): string[] {
  return Object.entries(AFFECT_STONE)
    .filter(([, p]) => p.confirmed === false)
    .map(([n]) => n);
}

// ------------------------------------------------- spells, stored, charmies
// Stage 86 (spells as stones): the Spells pane's own groups as stones.
// SPELL_STONE and CHARM_STONE hold Claude's picks of the round 3 page
// (`notes/research/stone-icons/round3.html`, `picks3.md`), pending the
// owner's choice. Four picks reuse an icon already drawn: chill touch the
// debuff's snowflake, store the Stored group's held spark, sleep the slept
// flag's Zz, and the generic charmie (charmie 1) the Spells pane's heart.

/** A spell (the Spells group and Stored: one icon per spell name, lower case) → its pick. */
export const SPELL_STONE: Readonly<Record<string, StonePick>> = {
  // the timed spells (sanctuary has its own stone)
  'breath of briskness': { icon: 'st-sp-breath-of-briskness', pick: 'breath-of-briskness-1' },
  shield: { icon: 'st-sp-shield', pick: 'shield-2' },
  armour: { icon: 'st-sp-armour', pick: 'armour-1' },
  strength: { icon: 'st-sp-strength', pick: 'strength-3' },
  'detect magic': { icon: 'st-sp-detect-magic', pick: 'detect-magic-1' },
  bless: { icon: 'st-sp-bless', pick: 'bless-1' },
  'detect evil': { icon: 'st-sp-detect-evil', pick: 'detect-evil-2' },
  'sense life': { icon: 'st-sp-sense-life', pick: 'sense-life-1' },
  shroud: { icon: 'st-sp-shroud', pick: 'shroud-1' },
  'night vision': { icon: 'st-sp-night-vision', pick: 'night-vision-3' },
  'protection from evil': { icon: 'st-sp-protection-from-evil', pick: 'protection-from-evil-4' },
  // the storable spells that are not timed spells
  'magic missile': { icon: 'st-sp-magic-missile', pick: 'magic-missile-1' },
  ventriloquate: { icon: 'st-sp-ventriloquate', pick: 'ventriloquate-1' },
  'detect invisibility': { icon: 'st-sp-detect-invisibility', pick: 'detect-invisibility-4' },
  'chill touch': { icon: 'st-chill-touch', pick: 'chill-touch-1' },
  'create light': { icon: 'st-sp-create-light', pick: 'create-light-2' },
  'locate magic': { icon: 'st-sp-locate-magic', pick: 'locate-magic-2' },
  'burning hands': { icon: 'st-sp-burning-hands', pick: 'burning-hands-2' },
  'find the path': { icon: 'st-sp-find-the-path', pick: 'find-the-path-1' },
  locate: { icon: 'st-sp-locate', pick: 'locate-1' },
  'call familiar': { icon: 'st-sp-call-familiar', pick: 'call-familiar-1' },
  'shocking grasp': { icon: 'st-sp-shocking-grasp', pick: 'shocking-grasp-4' },
  earthquake: { icon: 'st-sp-earthquake', pick: 'earthquake-2' },
  teleport: { icon: 'st-sp-teleport', pick: 'teleport-2' },
  'block door': { icon: 'st-sp-block-door', pick: 'block-door-1' },
  'lightning bolt': { icon: 'st-sp-lightning-bolt', pick: 'lightning-bolt-1' },
  'control weather': { icon: 'st-sp-control-weather', pick: 'control-weather-1' },
  store: { icon: 'stored', pick: 'store-1' },
  'colour spray': { icon: 'st-sp-colour-spray', pick: 'colour-spray-2' },
  'locate life': { icon: 'st-sp-locate-life', pick: 'locate-life-4' },
  'call lightning': { icon: 'st-sp-call-lightning', pick: 'call-lightning-1' },
  enchant: { icon: 'st-sp-enchant', pick: 'enchant-1' },
  scry: { icon: 'st-sp-scry', pick: 'scry-1' },
  charm: { icon: 'st-sp-charm', pick: 'charm-2' },
  sleep: { icon: 'slept', pick: 'sleep-1' },
  fireball: { icon: 'st-sp-fireball', pick: 'fireball-1' },
  'dispel magic': { icon: 'st-sp-dispel-magic', pick: 'dispel-magic-1' },
  'magic blast': { icon: 'st-sp-magic-blast', pick: 'magic-blast-3' },
  'watch room': { icon: 'st-sp-watch-room', pick: 'watch-room-2' },
  silence: { icon: 'st-sp-silence', pick: 'silence-2' },
  identify: { icon: 'st-sp-identify', pick: 'identify-2' },
  portal: { icon: 'st-sp-portal', pick: 'portal-1' },
};

/** A charmie (its name, lower case: `enslaved shadow`, `wood elf`, …) → its pick. */
export const CHARM_STONE: Readonly<Record<string, StonePick>> = {
  'enslaved shadow': { icon: 'st-ch-enslaved-shadow', pick: 'enslaved-shadow-1' },
  'wood elf': { icon: 'st-ch-wood-elf', pick: 'wood-elf-1' },
  'dreadful warg': { icon: 'st-ch-dreadful-warg', pick: 'dreadful-warg-1' },
};

/** The generic icon of the Spells pane's groups as stones: the sparkle; the charmie heart (charmie 1). */
export const GENERIC_SPELL_STONE = {
  spell: 'spell',
  stored: 'spell',
  charm: 'charm',
} as const satisfies Record<string, IconName>;

const SPELL_MEMO: Record<'spell' | 'stored', Map<string, IconName>> = { spell: new Map(), stored: new Map() };

/** A spell's icon, in the Spells group or Stored: its pick, else the group's generic. */
export function spellStoneIcon(name: string, group: 'spell' | 'stored'): IconName {
  const memo = SPELL_MEMO[group];
  let icon = memo.get(name);
  if (icon === undefined) {
    icon = usable(SPELL_STONE[name.trim().toLowerCase()]) ?? GENERIC_SPELL_STONE[group];
    memo.set(name, icon);
  }
  return icon;
}

/** A charmie's icon: its pick by name (articles stripped), else the generic charmie. */
export function charmStoneIcon(name: string): IconName {
  const n = name.trim().toLowerCase().replace(/^(a|an|the) /, '');
  return usable(CHARM_STONE[n]) ?? GENERIC_SPELL_STONE.charm;
}
