// Who leads the group (stage 81 part C, ADR 0174). GMCP's `Group.*` has no
// leader (notes/research/gmcp-group.md "Not in GMCP"), so it is read from
// MUME's text, as it was seen in the owner's run logs (Rasta, 2026-09-25 and
// 09-26):
//
//   You are now a member of Kvällulv's group.     → Kvällulv
//   Norsy transfers group leadership to you.      → you
//   You transfer group leadership to Norsy.       → Norsy
//   Norsy is now a group member.                  → you, when no leader is known
//                                                   (you grouped someone: only the
//                                                   leader can; joining a group
//                                                   prints the line above first)
//   Group Member    Hits    Mana   Moves State Room
//   ----------------------------------------------
//   Norsy        200/200 …                        → the first row: MUME lists the
//                                                   leader first (seen before and
//                                                   after a transfer)
//
// The caller forgets it when the group is gone (no members) and with the
// character. Unknown: null (the Comm cluster then puts you first, the map's
// rule). Pure TS; a line is rejected by one `includes` unless a `group`
// table is being read.

/** The leader: `self` (you), a name as MUME writes it, or null (not known). */
export type Leader = 'self' | string | null;

const JOINED = /^You are now a member of (.+)'s group\.$/;
const GIVEN = /^(\S+) transfers group leadership to you\.$/;
const GAVE = /^You transfer group leadership to (\S+)\.$/;
const ADDED = / is now a group member\.$/;
const HEAD = /^Group Member\s+Hits\s/;
const RULE = /^-{10,}\s*$/;
/** A table row's name: a player's one word, capitalised (an NPC's starts with an article). */
const ROW = /^(\p{Lu}[^\s]*)\s/u;

export class GroupLeader {
  leader: Leader = null;
  /** Reading a `group` table: 1 after its head, 2 after its rule. */
  private table = 0;

  /** One text line (not a prompt); true when the leader changed. */
  line(text: string): boolean {
    if (this.table > 0) {
      const step = this.table;
      this.table = 0;
      if (step === 1 && RULE.test(text)) {
        this.table = 2;
        return false;
      }
      if (step === 2) {
        const m = ROW.exec(text);
        if (m) return this.set(m[1]!);
      }
    }
    if (!text.includes('roup')) return false;
    if (HEAD.test(text)) {
      this.table = 1;
      return false;
    }
    let m = JOINED.exec(text);
    if (m) return this.set(m[1]!);
    if (GIVEN.test(text)) return this.set('self');
    m = GAVE.exec(text);
    if (m) return this.set(m[1]!);
    if (this.leader === null && ADDED.test(text) && !text.startsWith('You ')) return this.set('self');
    return false;
  }

  /** The group is gone, or the character changed: not known. True when it was known. */
  forget(): boolean {
    this.table = 0;
    return this.set(null);
  }

  /** Whether `name` (or you, `self`) leads; `selfName` is your character's name. */
  is(name: string | 'self', selfName: string | null): boolean {
    const l = this.leader;
    if (l === null) return false;
    const self = l === 'self' || (selfName !== null && l.toLowerCase() === selfName.toLowerCase());
    if (name === 'self') return self;
    return !self && l.toLowerCase() === name.toLowerCase();
  }

  private set(l: Leader): boolean {
    if (l === this.leader) return false;
    this.leader = l;
    return true;
  }
}
