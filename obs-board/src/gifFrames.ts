type Decoder = {
  tracks: {
    ready: Promise<void>;
    selectedTrack: { frameCount: number } | null;
  };
  decode(settings: { frameIndex: number }): Promise<{ image: VideoFrame }>;
  close(): void;
};
const ImageCodec = (
  globalThis as typeof globalThis & {
    ImageDecoder?: new (settings: {
      data: ArrayBuffer;
      type: string;
    }) => Decoder;
  }
).ImageDecoder;

export const canSeekGif = Boolean(ImageCodec);
const cache = new Map<string, Gif>();

export class Gif {
  users = 0;
  private decoder?: Decoder;
  private requests = new Map<number, Promise<string>>();
  private pending = 0;
  private evicted = false;
  constructor(private url: string) {}
  frame(index: number) {
    const previous = this.requests.get(index);
    if (previous) {
      this.requests.delete(index);
      this.requests.set(index, previous);
      return previous;
    }
    this.pending++;
    const result = this.decode(index).finally(() => {
      this.pending--;
      if (this.evicted && !this.pending) this.decoder?.close();
    });
    this.requests.set(index, result);
    if (this.requests.size > 18)
      this.requests.delete(this.requests.keys().next().value!);
    return result;
  }
  dispose() {
    this.evicted = true;
    if (!this.pending) this.decoder?.close();
  }
  private async decode(index: number) {
    if (ImageCodec) {
      if (!this.decoder) {
        const encoded = this.url.slice(this.url.indexOf(",") + 1);
        const data = Uint8Array.from(atob(encoded), (byte) =>
          byte.charCodeAt(0),
        );
        this.decoder = new ImageCodec({ data: data.buffer, type: "image/gif" });
      }
      await this.decoder.tracks.ready;
      const count = this.decoder.tracks.selectedTrack?.frameCount ?? 0;
      if (!count) throw Error("Could not decode the GIF.");
      const { image } = await this.decoder.decode({
        frameIndex: Math.min(count - 1, index),
      });
      try {
        return toFrame(image, image.displayWidth, image.displayHeight);
      } finally {
        image.close();
      }
    }
    // A frozen first frame is preferable to an animation that ignores the timeline.
    const encoded = this.url.slice(this.url.indexOf(",") + 1);
    const bytes = Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0));
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: "image/gif" }),
    );
    try {
      return toFrame(bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close();
    }
  }
}

function toFrame(image: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, 384 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL();
}

export function acquireGif(url: string) {
  const existing = cache.get(url);
  if (existing) cache.delete(url);
  const gif = existing ?? new Gif(url);
  cache.set(url, gif);
  gif.users++;
  prune();
  return gif;
}

export function releaseGif(gif: Gif) {
  gif.users--;
  prune();
}

function prune() {
  // Keep a small warm cache and retain active overlays even when several overlap.
  for (const [key, gif] of cache) {
    if (cache.size <= 4) return;
    if (gif.users === 0) {
      gif.dispose();
      cache.delete(key);
    }
  }
}

export function gifFrameIndex(ends: number[], time: number, loop: boolean) {
  if (!canSeekGif || !ends.length) return 0;
  const total = ends.at(-1)!;
  const at = loop ? time % total : time;
  let lo = 0,
    hi = ends.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ends[mid] <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
