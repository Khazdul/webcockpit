// The pictures of the signs over the rooms (../pins.ts, drawn by
// ../render/over.ts). They are SVG, which a worker cannot turn into a
// picture: the page bakes each when it is first needed (`signArt`,
// `signImage`), as it does the drawn tokens. Till then the sign is not
// drawn, and when it has come the map is drawn again. They live here, not
// on the card, so a renderer built again after a lost context has them.

export interface SignImagesHost {
  ask(name: string): void;
  /** One has come: draw again. */
  onChange(): void;
}

export class SignImages {
  /** Null: asked for, or it cannot be had. */
  private readonly map = new Map<string, ImageBitmap | null>();
  constructor(private readonly host: SignImagesHost) {}

  readonly picture = (name: string): ImageBitmap | null => {
    const got = this.map.get(name);
    if (got !== undefined) return got;
    this.map.set(name, null);
    this.host.ask(name);
    return null;
  };

  receive(name: string, bitmap?: ImageBitmap): void {
    if (!bitmap) return;
    if (this.map.get(name) !== null) return bitmap.close();
    this.map.set(name, bitmap);
    this.host.onChange();
  }
}
