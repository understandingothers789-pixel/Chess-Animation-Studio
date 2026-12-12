import { shortsCues } from "./shorts";
import { phaseStart, type Project, type timeline } from "./model";

export type Clip = ReturnType<typeof timeline>[number];
export type Transport = {
  from: number;
  to: number;
  at: number;
  epoch: number | null;
  run: number;
  clipId?: string;
  range?: NonNullable<Project["range"]>;
  rate?: number;
};

export const playbackNow = () => performance.timeOrigin + performance.now();

export function timed(transport: Transport, now = playbackNow()) {
  return Math.min(
    transport.to,
    transport.at +
      (transport.epoch === null
        ? 0
        : Math.max(0, now - transport.epoch) * (transport.rate ?? 1)),
  );
}

export function activeClip(clips: Clip[], transport: Transport, at: number) {
  // On completion keep the last pose of the selected range or move.
  const includeEnd = at === transport.to && transport.from < transport.to;
  let first = 0;
  let last = clips.length;
  while (first < last) {
    const middle = (first + last) >>> 1;
    const end = clips[middle].end;
    if (end < at || (end === at && !includeEnd)) first = middle + 1;
    else last = middle;
  }
  return clips[Math.min(first, clips.length - 1)];
}

export function recordingRange(clips: Clip[], range?: Project["range"]) {
  if (!clips.length) return;
  const first = clips.findIndex((clip) => clip.node.id === range?.start);
  const last = clips.findIndex((clip) => clip.node.id === range?.end);
  const start = first < 0 || last < 0 ? 0 : Math.min(first, last);
  const end = first < 0 || last < 0 ? clips.length - 1 : Math.max(first, last);
  const from = clips[start].start;
  const to = clips[end].end;
  const sourceDuration = to - from;
  const targetMs = first >= 0 && last >= 0 ? range?.targetMs : undefined;
  const duration = targetMs ?? sourceDuration;
  const ids: NonNullable<Project["range"]> = {
    start: clips[start].node.id,
    end: clips[end].node.id,
    targetMs,
  };
  return {
    clips: clips.slice(start, end + 1),
    from,
    to,
    duration,
    sourceDuration,
    rate: sourceDuration / duration,
    ids,
  };
}

export function retimeTransport(
  current: Transport,
  previous: Clip[],
  updated: Clip[],
  now = playbackNow(),
): Transport | null {
  if (!updated.length) return null;
  const audition = current.clipId
    ? updated.find((clip) => clip.node.id === current.clipId)
    : undefined;
  if (current.clipId && !audition) return null;
  const range = current.range && recordingRange(updated, current.range);
  const from = audition?.start ?? range?.from ?? 0;
  const to = audition?.end ?? range?.to ?? updated.at(-1)!.end;
  const rate = range?.rate ?? current.rate;
  const elapsed = timed(current, now);
  const shown = activeClip(previous, current, elapsed);
  const next = shown && updated.find((clip) => clip.node.id === shown.node.id);
  const nextTime = next
    ? Math.min(next.end, next.start + elapsed - shown.start)
    : from + elapsed - current.from;
  const at = Math.max(from, Math.min(to, nextTime));
  if (
    at === elapsed &&
    from === current.from &&
    to === current.to &&
    rate === current.rate
  )
    return current;
  const playing = current.epoch !== null && elapsed < current.to;
  return {
    ...current,
    from,
    to,
    at,
    rate,
    epoch: playing && at < to ? now : null,
  };
}

export function recordingCues(
  clips: Clip[],
  assets: Project["assets"],
  rate = 1,
) {
  const origin = clips[0]?.start ?? 0;
  const names = new Map(assets.map((asset) => [asset.id, asset.name]));
  return clips
    .flatMap(({ node, start }) => {
      const base = start - origin;
      const landing = phaseStart(node, "On landing");
      return [
        ...(node.cue?.trim()
          ? [{ at: base, text: node.cue.trim(), kind: "Narration" }]
          : []),
        { at: base + landing, text: node.san, kind: "Land" },
        ...shortsCues(node, landing - node.motion.travel, landing).map(
          (cue) => ({
            text: cue.text,
            at: base + cue.at,
            kind: "Effect",
          }),
        ),
        ...node.overlays.map((item) => ({
          at: base + phaseStart(node, item.phase) + item.offset,
          text: names.get(item.asset) ?? "Meme",
          kind: "Meme",
        })),
        ...(node.motion.follow !== "None"
          ? [
              {
                at: base + landing + node.motion.delay,
                text: node.motion.follow,
                kind: "Effect",
              },
            ]
          : []),
      ];
    })
    .sort((a, b) => a.at - b.at)
    .map((cue) => ({ ...cue, at: cue.at / rate }));
}
