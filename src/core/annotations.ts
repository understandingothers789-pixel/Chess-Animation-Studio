import { z } from "zod";
const finite = (min: number, max: number) =>
  z.number().finite().min(min).max(max);
export const captionSettings = z.object({
  placement: z
    .enum([
      "standard",
      "lower-third",
      "upper-caption",
      "centered-title",
      "social-safe",
    ])
    .default("standard"),
  maxWidth: finite(0.1, 1).default(0.88),
  maxLines: z.number().int().min(1).max(20).default(3),
  minSize: finite(12, 160).default(28),
  autoSize: z.boolean().default(true),
  scale: finite(0.5, 2).default(1),
  lineSpacing: finite(1, 2).default(1.3),
  weight: z.number().int().min(100).max(900).default(600),
  customMargins: z.boolean().default(false),
  top: finite(0, 0.45).default(0.06),
  bottom: finite(0, 0.45).default(0.12),
  left: finite(0, 0.4).default(0.06),
  right: finite(0, 0.4).default(0.06),
});
export const annotationSchema = z
  .object({
    id: z.string().max(100),
    lyric: z
      .object({
        text: z.string().max(500),
        color: z.string().regex(/^#[0-9a-f]{6}$/i),
        words: z
          .array(
            z.object({
              from: finite(0, 500).int(),
              to: finite(1, 500).int(),
              start: z.number().finite(),
              end: z.number().finite(),
            }),
          )
          .max(12),
      })
      .optional(),
    transcriptId: z.string().max(100).optional(),
    tipCaption: z.literal(true).optional(),
    kind: z.enum(["arrow", "circle", "square", "text", "caption"]),
    from: z.string().regex(/^[a-h][1-8]$/),
    to: z.string().regex(/^[a-h][1-8]$/),
    text: z.string().max(500),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    background: z.string().regex(/^#[0-9a-f]{6}$/i),
    width: finite(0.02, 0.3),
    opacity: finite(0, 1),
    hidden: z.boolean().optional(),
    canvasLocked: z.boolean().optional(),
    sourceAnnotationId: z.string().max(100).optional(),
    start: finite(0, 86400),
    end: finite(0, 86400),
    fade: finite(0, 5),
    entrance: z.enum(["fade", "pop", "none"]),
    exit: z.enum(["fade", "none"]),
    x: finite(0, 1),
    y: finite(0, 1),
    size: finite(12, 160),
    font: z.enum(["sans-serif", "serif", "monospace"]),
    align: z.enum(["left", "center", "right"]),
    outline: z.boolean(),
    shadow: z.boolean(),
    layout: captionSettings.prefault({}),
  })
  .refine((a) => a.end > a.start, {
    message: "Annotation end must follow its start",
  });
export type Annotation = z.infer<typeof annotationSchema>;
export type BoardMarkKind = "arrow" | "circle" | "square";
export function isBoardMark(kind: Annotation["kind"]): kind is BoardMarkKind {
  return kind === "arrow" || kind === "circle" || kind === "square";
}
export function activeLyricWord(a: Annotation, time: number) {
  if (!a.lyric || a.lyric.text !== a.text) return;
  const local = time - a.start;
  for (let i = a.lyric.words.length - 1; i >= 0; i--) {
    const word = a.lyric.words[i];
    if (local + 1e-8 >= word.start && local < word.end - 1e-8) return word;
  }
}

export function remapLyric(
  a: Annotation,
  start: number,
  map: (time: number) => number,
) {
  return (
    a.lyric && {
      ...a.lyric,
      words: a.lyric.words.map((word) => ({
        ...word,
        start: map(a.start + word.start) - start,
        end: map(a.start + word.end) - start,
      })),
    }
  );
}
export function annotationOpacity(a: Annotation, time: number) {
  if (a.hidden || time < a.start || time >= a.end) return 0;
  const ramp = (n: number) =>
    a.fade === 0 ? 1 : Math.min(1, Math.max(0, n / a.fade));
  return (
    a.opacity *
    (a.entrance === "none" ? 1 : ramp(time - a.start)) *
    (a.exit === "none" ? 1 : ramp(a.end - time))
  );
}
export function annotation(
  kind: Annotation["kind"],
  start: number,
): Annotation {
  return {
    id: crypto.randomUUID(),
    kind,
    from: "e2",
    to: "e4",
    text: kind === "caption" ? "Find the winning move!" : "Watch this square",
    color: "#c8e79c",
    background: "#173322",
    width: 0.09,
    opacity: 1,
    start,
    end: start + 3,
    fade: 0.25,
    entrance: "fade",
    exit: "fade",
    x: 0.5,
    y: 0.15,
    size: 48,
    font: "sans-serif",
    align: "center",
    outline: true,
    shadow: true,
    layout: captionSettings.parse({}),
  };
}
