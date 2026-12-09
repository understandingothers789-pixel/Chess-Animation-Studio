import React, { memo, useMemo, useState } from "react";
import { type Node, type Project } from "./model";
import { recordingCues, recordingRange, type Clip } from "./playback";
import { seconds } from "./Inspector";

type Range = NonNullable<ReturnType<typeof recordingRange>>;

export const RecordRange = memo(function RecordRange({
  clips,
  project,
  selected,
  setRange,
  playRange,
  setCue,
  exportCues,
}: {
  clips: Clip[];
  project: Project;
  selected: Node;
  setRange: (range: Range["ids"]) => void;
  playRange: (range: Range) => void;
  setCue: (cue: string) => void;
  exportCues: (content: string) => void;
}) {
  const range = useMemo(
    () => recordingRange(clips, project.range),
    [clips, project.range],
  );
  const [showCues, setShowCues] = useState(false);
  const cues = useMemo(
    () => (showCues ? recordingCues(range?.clips ?? [], project.assets) : []),
    [showCues, range, project.assets],
  );
  if (!range) return null;
  const choices = clips.map(({ node }, i) => (
    <option key={node.id} value={node.id}>
      {i + 1}. {node.san}
    </option>
  ));
  const save = (key: "start" | "end", id: string) => {
    const next = { ...range.ids, [key]: id };
    const first = clips.findIndex((clip) => clip.node.id === next.start);
    const last = clips.findIndex((clip) => clip.node.id === next.end);
    if (first > last) next[key === "start" ? "end" : "start"] = id;
    setRange(next);
  };
  return (
    <section className="record-range" aria-label="Record range controls">
      <div className="fields">
        <label>
          Start move
          <select
            value={range.ids.start}
            onChange={(e) => save("start", e.target.value)}
          >
            {choices}
          </select>
        </label>
        <label>
          End move
          <select
            value={range.ids.end}
            onChange={(e) => save("end", e.target.value)}
          >
            {choices}
          </select>
        </label>
      </div>
      <div className="button-row">
        <button className="primary" onClick={() => playRange(range)}>
          Replay range
        </button>
        <output aria-label="Range runtime">
          {seconds(range.to - range.from)}
        </output>
      </div>
      {selected.move && (
        <label>
          Narration cue for {selected.san}
          <input
            value={selected.cue ?? ""}
            maxLength={250}
            placeholder="Optional"
            onChange={(e) => setCue(e.target.value)}
          />
        </label>
      )}
      <details onToggle={(event) => setShowCues(event.currentTarget.open)}>
        <summary>Cue sheet</summary>
        <ol className="record-cues">
          {cues.map((cue, index) => (
            <li key={index}>
              <time>{seconds(cue.at)}</time>
              <span>
                {cue.kind} · {cue.text}
              </span>
            </li>
          ))}
        </ol>
        <button
          onClick={() =>
            exportCues(
              [
                `${project.title} · ${seconds(range.to - range.from)}`,
                ...cues.map(
                  (cue) => `${seconds(cue.at)}  ${cue.kind}  ${cue.text}`,
                ),
              ].join("\n"),
            )
          }
        >
          Download cue sheet
        </button>
      </details>
    </section>
  );
});
