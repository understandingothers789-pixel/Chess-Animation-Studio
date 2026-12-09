export const defaultMemeDuration = 700;

export function gifFrameDuration(milliseconds: number) {
  return Math.max(20, milliseconds || 100);
}

/** Read one GIF cycle's timing from its block headers without decoding pixels. */
export function gifFrameEnds(url: string): number[] {
  if (!url.startsWith("data:image/gif;base64,")) return [];

  const data = atob(url.slice(url.indexOf(",") + 1));
  const byte = (i: number) => data.charCodeAt(i);
  const colorTableLength = (flags: number) =>
    flags & 0x80 ? 3 * (2 << (flags & 7)) : 0;
  let offset = 13 + colorTableLength(byte(10));
  let delay = gifFrameDuration(0);
  let duration = 0;
  const ends: number[] = [];
  const skipBlocks = () => {
    while (offset < data.length) {
      const size = byte(offset++);
      if (size === 0) return;
      offset += size;
    }
  };

  while (offset < data.length) {
    const marker = byte(offset++);
    if (marker === 0x3b) return ends;

    if (marker === 0x21) {
      const kind = byte(offset++);
      if (kind === 0xf9 && byte(offset) === 4 && offset + 5 < data.length)
        delay = gifFrameDuration(
          (byte(offset + 2) + byte(offset + 3) * 256) * 10,
        );
      skipBlocks();
    } else if (marker === 0x2c && offset + 9 < data.length) {
      offset += 9 + colorTableLength(byte(offset + 8));
      offset++; // LZW minimum code size
      skipBlocks();
      duration += delay;
      ends.push(duration);
      delay = gifFrameDuration(0);
    } else break;
  }
  return [];
}

export function memeDuration(url: string) {
  const total = gifFrameEnds(url).at(-1);
  return total ? Math.max(50, Math.min(12000, total)) : defaultMemeDuration;
}
