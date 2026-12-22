// While MUME waits for a hidden answer (a password), only what the player
// types may go out: anything else would be taken as the answer. A rule that
// answers the prompt itself still may (a login by `#action`), and before the
// character is in the game also one that waits a little first.

export type From = 'hand' | 'text' | 'clock';

export interface GateHost {
  /** The server echoes: a password is asked for. */
  hidden(): boolean;
  playing(): boolean;
  say(text: string): void;
}

export class Gate {
  /** What made the core run now: a key or the mouse, the game's text, or a timer. */
  from: From = 'clock';
  private said = false;
  constructor(private readonly h: GateHost) {}

  /** Runs `fn` as the doing of `from`. */
  as<T>(from: From, fn: () => T): T {
    const was = this.from;
    this.from = from;
    try {
      return fn();
    } finally {
      this.from = was;
    }
  }

  /** True when a command nobody typed may go now; else the player is told, once for each prompt. */
  open(): boolean {
    const { hidden, playing, say } = this.h;
    if (!hidden()) {
      this.said = false;
      return true;
    }
    if (this.from === 'text' || (this.from === 'clock' && !playing())) return true;
    if (!this.said) say('MUME waits for a password: what a key, a button or a timer would send is not sent.');
    this.said = true;
    return false;
  }
}
