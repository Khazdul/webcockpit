// The stones' own icons (stage 77 H8, ADR 0166 addendum 34): the owner's
// picks of `notes/research/stone-icons/picks.md` (rounds 1–2) and of
// `picks3.md` (round 3, the spells and charmies of stage 86), taken from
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
  /** Blood of Sauron: a large drop of blood and a small one. */
  'st-blood-of-sauron': 'M10 3c-3.5 5-6 8-6 11.5a6 6 0 0 0 12 0C16 11 13.5 8 10 3z M7.3 14.5a2.7 2.7 0 0 0 2.7 2.7 M19 4c-1.2 1.8-2 2.8-2 4a2 2 0 0 0 4 0c0-1.2-.8-2.2-2-4z',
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
  /** breath of briskness 3: striding legs, speed lines (the owner's pick). */
  'st-sp-breath-of-briskness': 'M13 3l4 8-1 9h3 M13 3l-3 8-4 8 M2 9h4 M2 13h3',
  /** shield 4 (round 4, the owner's pair 4): a kite shield, an arrow swerving round it (dodge). */
  'st-sp-shield': 'M9 3.5l6 2.5-.8 7.5L9 20l-5.2-6.5L3 6z M18 3c4 3.5 4 11.5 0 16 M21.39 18.71L18 19L18.29 15.61',
  /** armour 4 (round 4, the owner's pair 4): a kite of layered plates (absorb). */
  'st-sp-armour': 'M12 2.5l7 3-1 8.5-6 7.5-6-7.5-1-8.5z M5.5 9h13 M6.3 13.5h11.4',
  /** strength 1 (round 4): an arm with a muscle. */
  'st-sp-strength': 'M3 19h12a4 4 0 0 0 4-4V6a2.5 2.5 0 0 0-2.5-2.5h-1A2.5 2.5 0 0 0 13 6v6C11.5 8.5 6 8 3 13z M13 8h6',
  /** detect magic 2: an eye, a spark for the pupil (the owner's pick). */
  'st-sp-detect-magic':
    'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M12 8.8L12.96 11.04L15.2 12L12.96 12.96L12 15.2L11.04 12.96L8.8 12L11.04 11.04z',
  /** bless 1: a star shining down. */
  'st-sp-bless': 'M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6z M7 18l-1 3 M12 18v3 M17 18l1 3',
  /** detect evil 2: an eye under horns. */
  'st-sp-detect-evil':
    'M3 15c3-4 6-5.5 9-5.5s6 1.5 9 5.5c-3 4-6 5.5-9 5.5s-6-1.5-9-5.5z M10 15a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M8 9.5C6 8 5.5 6 6 3.5 M16 9.5c2-1.5 2.5-3.5 2-6',
  /** sense life 5: a pulse spreading (the owner's pick). */
  'st-sp-sense-life': 'M12 12h.01 M7.5 12a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0 M4 6a10 10 0 0 0 0 12 M20 6a10 10 0 0 1 0 12',
  /** shroud 3 (round 4): a cloak half dissolved into dots. */
  'st-sp-shroud': 'M12 3c-4 0-6 4-6 8l-2 10h8V3 M14.5 4h.01 M16.8 7.2h.01 M17.6 11h.01 M18.4 14.5h.01 M19.2 18h.01 M15 21h.01 M15 10.5h.01 M15.5 15.5h.01',
  /** night vision 2: an eye under the moon (the owner's pick). */
  'st-sp-night-vision':
    'M2 15c3-4 6-5.5 10-5.5s7 1.5 10 5.5c-3 4-6 5.5-10 5.5s-7-1.5-10-5.5z M10 15a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M13 2.5a3.5 3.5 0 1 0 3.8 4.6 2.7 2.7 0 0 1-3.8-4.6z',
  /** protection from evil 4 (round 4): a blow bouncing off a halo. */
  'st-sp-protection-from-evil': 'M4.5 5.5a4.5 1.8 0 1 0 9 0a4.5 1.8 0 1 0 -9 0 M6.4 11.5a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0 M3 21c0-3.5 2.6-6 6-6s6 2.5 6 6 M22 10l-6.8-3.6 M15.2 6.4l4.5-4.4 M16.71 2.23L19.7 2L19.41 4.99',
  /** magic missile 1: a spark with a trail. */
  'st-sp-magic-missile': 'M16 4L17.2 6.8L20 8L17.2 9.2L16 12L14.8 9.2L12 8L14.8 6.8z M3 21l7-7 M3 15.5l4-4 M8.5 21l4-4',
  /** ventriloquate 1: a voice from over there. */
  'st-sp-ventriloquate': 'M8 4h13v9h-7l-4 4v-4H8z M3.5 19h.01 M5.5 15.5h.01',
  /** detect invisibility 2: an eye, a dotted pupil (the owner's pick). */
  'st-sp-detect-invisibility': 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M12 9h.01 M15 12h.01 M12 15h.01 M9 12h.01',
  /** create light 2: a candle. */
  'st-sp-create-light': 'M9 11h6v10H9z M12 11V9 M12 3c-1.5 2-2 3-2 4a2 2 0 0 0 4 0c0-1-.5-2-2-4z',
  /** locate magic 4: a sweep finds a spark (the owner's pick). */
  'st-sp-locate-magic':
    'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 12l6.4-6.4 M8 12.4L8.78 14.22L10.6 15L8.78 15.78L8 17.6L7.22 15.78L5.4 15L7.22 14.22z',
  /** burning hands 3: fire from the fingertips (the owner's pick). */
  'st-sp-burning-hands':
    'M6 21v-6 M10 21v-8 M14 21v-8 M18 21v-6 M6 10c-1-1-1-3 0-5 1 2 2 3 0 5 M10 8c-1-1-1-3 0-5 1 2 2 3 0 5 M14 8c-1-1-1-3 0-5 1 2 2 3 0 5 M18 10c-1-1-1-3 0-5 1 2 2 3 0 5',
  /** find the path 2: a dotted way to the X (the owner's pick). */
  'st-sp-find-the-path': 'M4 20h.01 M7 17.5h.01 M10 15.5h.01 M13 13h.01 M15 10h.01 M17 6l3 3 M20 6l-3 3',
  /** locate 3: a lens on a box (the owner's pick). */
  'st-sp-locate': 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0 M15.3 15.3L20 20 M7.5 8.5h6v4.5h-6z',
  /** call familiar 5: a whistle (the owner's pick). */
  'st-sp-call-familiar': 'M3 10h12a4 4 0 1 1-4 4H3z M15 6.5l2-2 M18.5 8.5l2-1',
  /** shocking grasp 5: crackling claws (the owner's pick). */
  'st-sp-shocking-grasp': 'M5 4l2 4-2 3 2 4 M11 3l2 4-2 4 2 4-2 4 M17 4l2 4-2 3 2 4',
  /** earthquake 2: a shaking mountain. */
  'st-sp-earthquake': 'M3 20l6-10 3 4 3-5 6 11z M1.5 9v4 M22.5 9v4',
  /** teleport 3: a broken arrow (the owner's pick). */
  'st-sp-teleport': 'M3 12h4 M17 12h4 M18 9l3 3-3 3 M10.5 12h.01 M13.5 12h.01',
  /** block door 1: a barred door. */
  'st-sp-block-door': 'M6 3h12v18H6z M3 12h18',
  /** lightning bolt 1: a striking bolt. */
  'st-sp-lightning-bolt': 'M15 2L8 11h7l-7 11 M8 22v-5 M8 22l4-3',
  /** control weather 1: a sun behind a cloud. */
  'st-sp-control-weather':
    'M7 20h9a3.8 3.8 0 0 0 .5-7.6 5 5 0 0 0-9.4 1.5A3.1 3.1 0 0 0 7 20z M13 7.5a4 4 0 0 1 7 3.5 M16.5 2.5v1.5 M21.5 5.5l-1 1 M10.5 4.5l1 1',
  /** colour spray 2: a prism. */
  'st-sp-colour-spray': 'M12 4l7 13H5z M2 12l6.5-1 M15.5 10l6-3 M16.5 12h5.5 M17 14l5 3',
  /** store 4: an hourglass with a spark (the owner's pick). */
  'st-sp-store': 'M6 3h12 M6 21h12 M7 3c0 5 5 6 5 9s-5 4-5 9 M17 3c0 5-5 6-5 9s5 4 5 9 M12 17h.01',
  /** locate life 5: a heartbeat under a lens (the owner's pick). */
  'st-sp-locate-life': 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0 M15.3 15.3L20 20 M5.5 10.5h2.2l1.3-2.5 2 5 1.3-2.5h2',
  /** call lightning 5: three bolts falling (the owner's pick). */
  'st-sp-call-lightning': 'M6 3l-2 5h3l-2 5 M13 3l-2 5h3l-2 5 M20 3l-2 5h3l-2 5 M3 21h18',
  /** enchant 5: an anvil and a spark (the owner's pick). */
  'st-sp-enchant':
    'M3 13h13l3 1.5v1h-3c-1 1.5-2.5 2-4 2v3H7v-3c-2 0-3.5-1.5-4-4.5z M16 2.5L17.05 4.95L19.5 6L17.05 7.05L16 9.5L14.95 7.05L12.5 6L14.95 4.95z',
  /** scry 4: a far-seeing eye (the owner's pick). */
  'st-sp-scry': 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0 M12 1v2 M12 21v2',
  /** charm 2: puppet strings. */
  'st-sp-charm':
    'M4 3.5h16 M7 3.5v8 M17 3.5v8 M12 3.5v3 M10 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M8 18c0-3 1.8-5 4-5s4 2 4 5 M7 11.5l2 2.5 M17 11.5l-2 2.5',
  /** fireball 3: an explosion (the owner's pick). */
  'st-sp-fireball': 'M12 3l2 5 5-2-2 5 5 1-5 3 3 5-5-2-1 5-2-5-5 3 2-5-5-2 5-2-3-4 5 1z',
  /** dispel magic 1: a spark struck through. */
  'st-sp-dispel-magic': 'M12 4L14.4 9.6L20 12L14.4 14.4L12 20L9.6 14.4L4 12L9.6 9.6z M3 3l18 18',
  /** magic blast 5: a bomb, its fuse lit (the owner's pick). */
  'st-sp-magic-blast': 'M5.5 14.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0 M10 8.3V6h4v2.3 M12 6c0-2 1.5-3 3-3 M18 2.5l1.5-1 M18.5 4.5h2',
  /** watch room 1: an eye in a doorway (the owner's pick). */
  'st-sp-watch-room': 'M6 21V8a6 6 0 0 1 12 0v13 M4 21h16 M8.5 13c1-1.5 2.2-2.2 3.5-2.2s2.5.7 3.5 2.2c-1 1.5-2.2 2.2-3.5 2.2s-2.5-.7-3.5-2.2z',
  /** silence 2: a speech bubble struck. */
  'st-sp-silence': 'M3 5h14v9H9l-4 4v-4H3z M3 3l18 18',
  /** identify 2: an i in a ring. */
  'st-sp-identify': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M12 11v6 M12 7.5v.01',
  /** portal 1: an oval gate. */
  'st-sp-portal': 'M5 12a7 9.5 0 1 0 14 0a7 9.5 0 1 0 -14 0 M8.5 12a3.5 6 0 1 0 7 0a3.5 6 0 1 0 -7 0',

  // ------------------------------------------------ charmies (round 3)
  /** enslaved shadow 2: a shadow in a shackle (the owner's pick). */
  'st-ch-enslaved-shadow': 'M7 21V10a5 5 0 0 1 10 0v11 M10 10h.01 M14 10h.01 M3 15h4 M17 15h4',
  /** wood elf 1: a bow and arrow. */
  'st-ch-wood-elf': 'M6 3c8 3 8 15 0 18 M6 3v18 M3 12h16 M16 9l3 3-3 3',
  /** dreadful warg 5: a snarling muzzle (the owner's pick). */
  'st-ch-dreadful-warg': 'M3 13l6-7 3-3 2 5 7 2-2 4h-6l3 3-3 3H8z M10 10h.01',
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
// SPELL_STONE and CHARM_STONE hold the picks of the round 3 page
// (`notes/research/stone-icons/round3.html`, `picks3.md`): the owner's
// (2026-11-30) where named, Claude's for the rest. Shield, armour,
// strength, shroud (round 3's 3 for now) and protection from evil wait for
// round 4 (`round4.html`). Three picks reuse an icon already drawn: chill
// touch the debuff's snowflake, sleep the slept flag's Zz, and the generic
// charmie (charmie 1) the Spells pane's heart.

/** A spell (the Spells group and Stored: one icon per spell name, lower case) → its pick. */
export const SPELL_STONE: Readonly<Record<string, StonePick>> = {
  // the timed spells (sanctuary has its own stone)
  'breath of briskness': { icon: 'st-sp-breath-of-briskness', pick: 'breath-of-briskness-3' },
  shield: { icon: 'st-sp-shield', pick: 'shield-r4-4' },
  armour: { icon: 'st-sp-armour', pick: 'armour-r4-4' },
  strength: { icon: 'st-sp-strength', pick: 'strength-r4-1' },
  'detect magic': { icon: 'st-sp-detect-magic', pick: 'detect-magic-2' },
  bless: { icon: 'st-sp-bless', pick: 'bless-1' },
  'detect evil': { icon: 'st-sp-detect-evil', pick: 'detect-evil-2' },
  'sense life': { icon: 'st-sp-sense-life', pick: 'sense-life-5' },
  shroud: { icon: 'st-sp-shroud', pick: 'shroud-r4-3' },
  'night vision': { icon: 'st-sp-night-vision', pick: 'night-vision-2' },
  'protection from evil': { icon: 'st-sp-protection-from-evil', pick: 'protection-from-evil-r4-4' },
  // the storable spells that are not timed spells
  'magic missile': { icon: 'st-sp-magic-missile', pick: 'magic-missile-1' },
  ventriloquate: { icon: 'st-sp-ventriloquate', pick: 'ventriloquate-1' },
  'detect invisibility': { icon: 'st-sp-detect-invisibility', pick: 'detect-invisibility-2' },
  'chill touch': { icon: 'st-chill-touch', pick: 'chill-touch-1' },
  'create light': { icon: 'st-sp-create-light', pick: 'create-light-2' },
  'locate magic': { icon: 'st-sp-locate-magic', pick: 'locate-magic-4' },
  'burning hands': { icon: 'st-sp-burning-hands', pick: 'burning-hands-3' },
  'find the path': { icon: 'st-sp-find-the-path', pick: 'find-the-path-2' },
  locate: { icon: 'st-sp-locate', pick: 'locate-3' },
  'call familiar': { icon: 'st-sp-call-familiar', pick: 'call-familiar-5' },
  'shocking grasp': { icon: 'st-sp-shocking-grasp', pick: 'shocking-grasp-5' },
  earthquake: { icon: 'st-sp-earthquake', pick: 'earthquake-2' },
  teleport: { icon: 'st-sp-teleport', pick: 'teleport-3' },
  'block door': { icon: 'st-sp-block-door', pick: 'block-door-1' },
  'lightning bolt': { icon: 'st-sp-lightning-bolt', pick: 'lightning-bolt-1' },
  'control weather': { icon: 'st-sp-control-weather', pick: 'control-weather-1' },
  store: { icon: 'st-sp-store', pick: 'store-4' },
  'colour spray': { icon: 'st-sp-colour-spray', pick: 'colour-spray-2' },
  'locate life': { icon: 'st-sp-locate-life', pick: 'locate-life-5' },
  'call lightning': { icon: 'st-sp-call-lightning', pick: 'call-lightning-5' },
  enchant: { icon: 'st-sp-enchant', pick: 'enchant-5' },
  scry: { icon: 'st-sp-scry', pick: 'scry-4' },
  charm: { icon: 'st-sp-charm', pick: 'charm-2' },
  sleep: { icon: 'slept', pick: 'sleep-1' },
  fireball: { icon: 'st-sp-fireball', pick: 'fireball-3' },
  'dispel magic': { icon: 'st-sp-dispel-magic', pick: 'dispel-magic-1' },
  'magic blast': { icon: 'st-sp-magic-blast', pick: 'magic-blast-5' },
  'watch room': { icon: 'st-sp-watch-room', pick: 'watch-room-1' },
  silence: { icon: 'st-sp-silence', pick: 'silence-2' },
  identify: { icon: 'st-sp-identify', pick: 'identify-2' },
  portal: { icon: 'st-sp-portal', pick: 'portal-1' },
};

/** A charmie (its name, lower case: `enslaved shadow`, `wood elf`, …) → its pick. */
export const CHARM_STONE: Readonly<Record<string, StonePick>> = {
  'enslaved shadow': { icon: 'st-ch-enslaved-shadow', pick: 'enslaved-shadow-2' },
  'wood elf': { icon: 'st-ch-wood-elf', pick: 'wood-elf-1' },
  'dreadful warg': { icon: 'st-ch-dreadful-warg', pick: 'dreadful-warg-5' },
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
