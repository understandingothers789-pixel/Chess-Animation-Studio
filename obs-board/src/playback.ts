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
};

export function timed(transport: Transport, now = Date.now()) {
  return Math.min(
    transport.to,
    transport.at +
      (transport.epoch === null ? 0 : Math.max(0, now - transport.epoch)),
  );
}

export function recordingRange(clips: Clip[], range?: Project["range"]) {
  if (!clips.length) return;
  const first = clips.findIndex((clip) => clip.node.id === range?.start);
  const last = clips.findIndex((clip) => clip.node.id === range?.end);
  const start = first < 0 || last < 0 ? 0 : Math.min(first, last);
  const end = first < 0 || last < 0 ? clips.length - 1 : Math.max(first, last);
  return {
    clips: clips.slice(start, end + 1),
    from: clips[start].start,
    to: clips[end].end,
    ids: { start: clips[start].node.id, end: clips[end].node.id },
  };
}

export function recordingCues(clips: Clip[], assets: Project["assets"]) {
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
    .sort((a, b) => a.at - b.at);
}
