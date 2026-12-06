import {
  quickCaptionPositions,
  type QuickCaptionPosition,
} from "./captions/safeAreas";
import { annotation, type Annotation } from "./annotations";
import type { Project, PlaybackMode } from "./project";
import {
  compileStoryboard,
  presentationDuration,
  invalidateStoryboard,
} from "./storyboard";
import {
  transcriptSchema,
  type TimedWord,
  type Transcript,
} from "./transcriptModel";
export type Phrase = { text: string; start: number; end: number };
const word = (
  text: string,
  start: number,
  end: number,
  timing: TimedWord["timing"],
): TimedWord => ({
  id: crypto.randomUUID(),
  text: text.trim(),
  start,
  end,
  timing,
});
const clock = (s: string) => {
  const parts = s.replace(",", ".").split(":").map(Number);
  if (
    parts.some((n) => !Number.isFinite(n) || n < 0) ||
    parts.length < 2 ||
    parts.length > 3 ||
    parts.slice(-2).some((n) => n >= 60)
  )
    throw Error("Invalid subtitle timestamp");
  return parts.reduce((a, n) => a * 60 + n, 0);
};
/** Accept actual word timings; cue imports keep their cue timing provenance. */
export function parseTranscript(
  input: string,
  name: string,
  mode: PlaybackMode,
): Transcript {
  if (input.length > 4_000_000) throw Error("Transcript exceeds 4 MB.");
  const text = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  let words: TimedWord[] = [];
  if (text.startsWith("{") || text.startsWith("[")) {
    const data = JSON.parse(text);
    const rows = Array.isArray(data)
      ? data
      : Array.isArray(data.words)
        ? data.words
        : data.segments?.flatMap((s: any) => s.words ?? []);
    if (Array.isArray(data.transcription)) {
      for (const cue of data.transcription) {
        const tokens = String(cue.text ?? "")
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        for (const token of tokens)
          words.push(
            word(
              token,
              cue.offsets?.from / 1000,
              cue.offsets?.to / 1000,
              tokens.length === 1 ? "word" : "cue",
            ),
          );
      }
    } else {
      if (!Array.isArray(rows) || !rows.length)
        throw Error(
          "JSON must contain word timestamps (words or segments[].words with start/end).",
        );
      words = rows.flatMap((v: any) => {
        const tokens = String(v.word ?? v.text ?? "")
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        return tokens.map((token) =>
          word(token, v.start, v.end, tokens.length === 1 ? "word" : "cue"),
        );
      });
    }
  } else {
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].includes("-->")) continue;
      const [from, to] = lines[i]
        .split("-->")
        .map((s) => s.trim().split(/\s/)[0]);
      const start = clock(from),
        end = clock(to);
      let content = "";
      while (i + 1 < lines.length && lines[i + 1].trim())
        content += (content ? " " : "") + lines[++i].replace(/<[^>]*>/g, "");
      const tokens = content.trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) words.push(word(token, start, end, "cue"));
    }
  }
  if (!words.length)
    throw Error(
      "No timed words found. Import SRT, WebVTT, or word-timed Whisper JSON.",
    );
  // Preserve words in each cue; sort cues/words chronologically.
  words.sort((a, b) => a.start - b.start);
  return transcriptSchema.parse({
    id: crypto.randomUUID(),
    name,
    mode,
    offset: 0,
    words,
  });
}
/** Cue-only words share cue bounds. Estimate phrase timing within that cue only;
 * never label these estimates as individual speech-word timestamps. */
function timedPhrases(t: Transcript, maxWords: number, pause: number) {
  if (!Number.isInteger(maxWords) || maxWords < 1 || maxWords > 12)
    throw Error("Choose 1–12 words per caption.");
  const adjusted: TimedWord[] = [];
  for (let i = 0; i < t.words.length; ) {
    const w = t.words[i];
    if (w.timing === "word") {
      adjusted.push(w);
      i++;
      continue;
    }
    let j = i + 1;
    while (
      j < t.words.length &&
      t.words[j].timing === "cue" &&
      t.words[j].start === w.start &&
      t.words[j].end === w.end
    )
      j++;
    for (let k = i; k < j; k++)
      adjusted.push({
        ...t.words[k],
        start: w.start + ((w.end - w.start) * (k - i)) / (j - i),
        end: w.start + ((w.end - w.start) * (k - i + 1)) / (j - i),
      });
    i = j;
  }
  const result: (Phrase & { words: TimedWord[] })[] = [];
  let batch: TimedWord[] = [];
  const flush = () => {
    if (batch.length) {
      result.push({
        words: batch,
        text: batch.map((w) => w.text).join(" "),
        start: batch[0].start + t.offset,
        end: Math.max(...batch.map((w) => w.end)) + t.offset,
      });
      batch = [];
    }
  };
  for (const w of adjusted) {
    if (
      batch.length &&
      (batch.length >= maxWords ||
        w.start - batch.at(-1)!.end > pause ||
        /[.!?。！？]$/.test(batch.at(-1)!.text))
    )
      flush();
    batch.push(w);
  }
  flush();
  for (let i = 0; i < result.length - 1; i++) {
    if (result[i + 1].start <= result[i].start)
      throw Error(
        "Word timings cannot form separate phrases at the same timestamp. Correct the timing or use a larger phrase size.",
      );
    result[i].end = Math.min(result[i].end, result[i + 1].start);
  }
  return result;
}
export type TranscriptCaptionStyle = "standard" | "karaoke";

export function captionPhrases(
  t: Transcript,
  maxWords = 5,
  style: TranscriptCaptionStyle = "standard",
): Phrase[] {
  return timedPhrases(t, maxWords, style === "karaoke" ? 0.32 : 0.7).map(
    ({ text, start, end }) => ({ text, start, end }),
  );
}

/** Add an authored line on the output clock with an adjustable timing for each word. */
export function addManualLyrics(
  existing: Transcript | undefined,
  mode: PlaybackMode,
  text: string,
  start: number,
  end: number,
  duration: number,
): Transcript {
  const tokens = text.trim().split(/\s+/u).filter(Boolean);
  if (!tokens.length) throw Error("Enter at least one lyric word.");
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start ||
    end > duration + 1e-8
  )
    throw Error(
      "Choose a start and end inside the timeline, with the end after the start.",
    );
  const offset = existing?.offset ?? 0;
  const words = (existing?.words ?? []).filter(
    (w) => w.end + offset <= start + 1e-8 || w.start + offset >= end - 1e-8,
  );
  const nextOffset = Math.min(offset, start);
  const span = (end - start) / tokens.length;
  return transcriptSchema.parse({
    id: existing?.id ?? crypto.randomUUID(),
    name: existing?.name ?? "Manual lyrics",
    mode,
    offset: nextOffset,
    words: [
      ...words.map((w) => ({
        ...w,
        start: w.start + offset - nextOffset,
        end: w.end + offset - nextOffset,
      })),
      ...tokens.map((token, i) =>
        word(
          token,
          start + i * span - nextOffset,
          start + (i + 1) * span - nextOffset,
          "word",
        ),
      ),
    ].sort((a, b) => a.start - b.start),
  });
}

export function correctLyrics(t: Transcript, lyrics: string): Transcript {
  const tokens = lyrics.trim().split(/\s+/u).filter(Boolean);
  if (tokens.length !== t.words.length)
    throw Error(
      `The transcript has ${t.words.length} timed words and the pasted lyrics have ${tokens.length}. Correct matching words in sections using the word editor, or import a verified word-timed transcript.`,
    );
  return transcriptSchema.parse({
    ...t,
    words: t.words.map((word, i) => ({ ...word, text: tokens[i] })),
  });
}

export function quickCaption(
  time: number,
  end: number,
  position?: QuickCaptionPosition,
): Annotation {
  if (!Number.isFinite(end) || end < 0.05)
    throw Error(
      "Add a shot or extend the composition before adding a caption.",
    );
  const start = Math.max(0, Math.min(time, end - 0.05));
  const caption = annotation("caption", start);
  const preset = position ? quickCaptionPositions[position] : undefined;
  return {
    ...caption,
    ...(preset
      ? {
          size: 42,
          layout: {
            ...caption.layout,
            placement: preset.placement,
            maxLines: 2,
          },
        }
      : {}),
    text: "Your caption",
    end: Math.min(end, start + 3),
    entrance: "none",
    exit: "none",
    y: preset?.y ?? 0.82,
  };
}
export function replaceTranscript(p: Project, t: Transcript) {
  transcriptSchema.parse(t);
  const id = p.transcripts?.find((v) => v.mode === t.mode)?.id ?? t.id;
  p.transcripts = [
    ...(p.transcripts ?? []).filter((v) => v.mode !== t.mode),
    { ...structuredClone(t), id },
  ];
}
/** Recognition uses the original file; retain only the audible soundtrack range. */
export function alignNarrationTranscript(
  t: Transcript,
  music: Project["music"],
): Transcript {
  const end = music.trimEnd > 0 ? music.trimEnd : Infinity;
  const words = t.words
    .filter((w) => w.end > music.trimStart && w.start < end)
    .map((w) => ({
      ...w,
      start: Math.max(music.trimStart, w.start),
      end: Math.min(end, w.end),
    }));
  if (!words.length)
    throw Error(
      "No recognized speech falls within the soundtrack trim. Adjust its trim and try again.",
    );
  return { ...t, words, offset: music.offset - music.trimStart };
}
/** Generated phrases are ordinary editable annotations. Clip them at shot
 * boundaries in OUTPUT time, without changing source moves or audio mappings. */
export function generateTranscriptCaptions(
  p: Project,
  t: Transcript,
  maxWords: number,
  style: TranscriptCaptionStyle = "standard",
  highlight = "#FFD26A",
) {
  t = { ...t, id: p.transcripts?.find((v) => v.mode === t.mode)?.id ?? t.id };
  const end = presentationDuration(p, t.mode);
  const outputWords = t.words.filter(
    (w) => w.end + t.offset > 0 && w.start + t.offset < end,
  );
  const karaoke = style === "karaoke";
  const tip = t.mode === "storyboard" && p.format === "vertical" && p.chessTips;
  const phrases = timedPhrases(
    { ...t, words: outputWords },
    maxWords,
    karaoke ? 0.32 : 0.7,
  );
  if (end < 0.05) throw Error("Add a shot or extend the composition first.");
  const make = (
    phrase: (typeof phrases)[number],
    start: number,
    finish: number,
    offset = 0,
  ): Annotation => {
    const base = annotation("caption", start);
    let position = 0;
    const words = karaoke
      ? phrase.words.map((word) => {
          const from = position;
          position += word.text.length;
          return {
            from,
            to: position,
            start: word.start + t.offset - offset - start,
            end: word.end + t.offset - offset - start,
          };
        })
      : undefined;
    return {
      ...base,
      text: phrase.text,
      end: finish,
      entrance: "none",
      exit: "none",
      fade: 0,
      y: tip ? 0.91 : karaoke ? 0.73 : 0.82,
      transcriptId: t.id,
      ...(words && {
        lyric: { text: phrase.text, words, color: highlight },
        size: tip ? 57 : 92,
        background: "#101519",
        color: "#F8FAFF",
      }),
      layout: {
        ...base.layout,
        maxLines: 2,
        autoSize: true,
        ...(karaoke && {
          placement: "social-safe" as const,
          weight: 900,
          lineSpacing: 1.18,
          maxWidth: 0.78,
        }),
        ...(tip && {
          customMargins: true,
          top: 0.06,
          bottom: 0.05,
          left: 0.15,
          right: 0.15,
          maxWidth: 0.7,
        }),
      },
    };
  };
  const visible = phrases.filter((v) => v.end > 0 && v.start < end);
  if (!visible.length)
    throw Error(
      "Transcript falls outside this timeline. Adjust its offset first.",
    );
  if (visible.some((v) => v.text.length > 500))
    throw Error(
      "A caption exceeds 500 characters. Use fewer words per caption.",
    );
  const ids = new Set(
    (p.transcripts ?? []).filter((v) => v.mode === t.mode).map((v) => v.id),
  );
  ids.add(t.id);
  let count = 0;
  if (t.mode === "source") {
    const keep = p.annotations.filter(
      (a) => !a.transcriptId || !ids.has(a.transcriptId),
    );
    const added = visible.map((v) =>
      make(v, Math.max(0, v.start), Math.min(end, v.end)),
    );
    if (keep.length + added.length > 5000)
      throw Error("Too many source captions (maximum 5,000).");
    p.annotations = [...keep, ...added];
    count = added.length;
  } else {
    const replacements = compileStoryboard(p).shots.map((e) => {
      const keep = e.shot.annotations.filter(
        (a) => !a.transcriptId || !ids.has(a.transcriptId),
      );
      const added = visible
        .filter((v) => v.start < e.end && v.end > e.start)
        .map((v) =>
          make(
            v,
            Math.max(0, v.start - e.start),
            Math.min(e.shot.duration, v.end - e.start),
            e.start,
          ),
        );
      if (keep.length + added.length > 2000)
        throw Error(`Too many captions in ${e.shot.name} (maximum 2,000).`);
      count += added.length;
      return { id: e.shot.id, annotations: [...keep, ...added] };
    });
    for (const r of replacements) {
      const shot = p.storyboard.shots.find((s) => s.id === r.id)!;
      shot.annotations = r.annotations;
    }
  }
  replaceTranscript(p, t);
  invalidateStoryboard(p);
  return { count, outside: t.words.length - outputWords.length };
}
