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
  const [target, setTarget] = useState("");
  const cues = useMemo(
    () =>
      showCues
        ? recordingCues(range?.clips ?? [], project.assets, range?.rate)
        : [],
    [showCues, range, project.assets],
  );
  if (!range) return null;
  const fit = (targetMs?: number) => {
    if (targetMs === undefined) {
      const { start, end } = range.ids;
      setRange({ start, end });
    } else setRange({ ...range.ids, targetMs });
  };
  const requested = Math.round(Number(target) * 1000);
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
      <details className="range-fit">
        <summary>Fit to length</summary>
        <div className="button-row" role="group" aria-label="Target presets">
          {[15, 30, 60].map((duration) => (
            <button
              key={duration}
              type="button"
              aria-pressed={range.ids.targetMs === duration * 1000}
              onClick={() => {
                setTarget(String(duration));
                fit(duration * 1000);
              }}
            >
              {duration} s
            </button>
          ))}
          {range.ids.targetMs && (
            <button
              type="button"
              onClick={() => {
                setTarget("");
                fit();
              }}
            >
              Use original timing
            </button>
          )}
        </div>
        <div className="look-controls">
          <label>
            Target seconds
            <input
              type="number"
              min="1"
              max="600"
              step="0.001"
              placeholder={String(range.duration / 1000)}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={
              !Number.isFinite(requested) ||
              requested < 1000 ||
              requested > 600000
            }
            onClick={() => fit(requested)}
          >
            Fit range
          </button>
        </div>
        {range.ids.targetMs && (
          <p className="muted small">
            Source {seconds(range.sourceDuration)} · {range.rate.toFixed(2)}×
            playback speed
          </p>
        )}
      </details>
      <div className="button-row">
        <button className="primary" onClick={() => playRange(range)}>
          Replay range
        </button>
        <output aria-label="Range runtime">{seconds(range.duration)}</output>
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
                `${project.title} · ${seconds(range.duration)}`,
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
