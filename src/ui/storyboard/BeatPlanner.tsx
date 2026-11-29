import { useEffect, useMemo, useRef, useState } from "react";
import { pinEvents, pinLabels, type PinEvent } from "../../core/beatPins";
import type { Project } from "../../core/project";
import {
  planStoryBeats,
  applyStoryBeatPlan,
} from "../../core/storyBeatPlanner";
import { StoryDraftPreview } from "./StoryDraftPreview";
import type { AudioPlayer } from "../audio";
import type { Edit } from "../state";

export function BeatPlanner({
  p,
  selected,
  edit,
  assets,
  audio,
  fps,
  close,
  report,
}: {
  p: Project;
  selected: string | null;
  edit: Edit;
  assets: Record<string, string>;
  audio: AudioPlayer | null;
  fps: number;
  close: () => void;
  report: (message: string) => void;
}) {
  const shots = p.storyboard.shots.filter((shot) => shot.kind === "move-range");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const [priority, setPriority] = useState(
    shots.find((shot) => shot.id === selected)?.id ?? shots[0]?.id ?? "",
  );
  const [event, setEvent] = useState<PinEvent>("landing");
  const [shift, setShift] = useState(0.6);
  const [includeDetected, setIncludeDetected] = useState(
    !p.storyboard.beats.length,
  );
  const [planned, setPlanned] = useState(false);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [audition, setAudition] = useState(false);
  const rows = useMemo(
    () =>
      planned ? planStoryBeats(p, priority, event, shift, includeDetected) : [],
    [p, planned, priority, event, shift, includeDetected],
  );
  const selectedSuggestions = useMemo(
    () =>
      rows.flatMap(({ suggestion }) =>
        suggestion && !excluded.has(suggestion.shotId) ? [suggestion] : [],
      ),
    [rows, excluded],
  );
  const preview = useMemo(() => {
    if (!audition || !selectedSuggestions.length) return null;
    const draft = { ...p, storyboard: { ...p.storyboard } };
    applyStoryBeatPlan(draft, selectedSuggestions);
    return draft;
  }, [p, audition, selectedSuggestions]);
  const reset = () => {
    setPlanned(false);
    setExcluded(new Set());
    setAudition(false);
  };
  return (
    <dialog
      ref={dialog}
      className="template-panel"
      aria-labelledby="beat-planner-heading"
      onClose={close}
    >
      <h2 id="beat-planner-heading">Storyboard Beat Planner</h2>
      <p className="hint">
        Choose the main hit. Other shots use piece landings. Shot boundaries and
        existing pins stay in place.
      </p>
      <div className="button-row">
        <label>
          Priority shot
          <select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              reset();
            }}
          >
            {shots.map((shot, i) => (
              <option key={shot.id} value={shot.id}>
                {i + 1}. {shot.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Priority cue
          <select
            value={event}
            onChange={(e) => {
              setEvent(e.target.value as PinEvent);
              reset();
            }}
          >
            {pinEvents.map((cue) => (
              <option key={cue} value={cue}>
                {pinLabels[cue]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Maximum shift
          <select
            value={shift}
            onChange={(e) => {
              setShift(Number(e.target.value));
              reset();
            }}
          >
            {[0.2, 0.4, 0.6, 1].map((seconds) => (
              <option key={seconds} value={seconds}>
                {seconds} s
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={includeDetected}
            onChange={(e) => {
              setIncludeDetected(e.target.checked);
              reset();
            }}
          />{" "}
          Include detected soundtrack hits
        </label>
        <button
          onClick={() => {
            setExcluded(new Set());
            setAudition(false);
            setPlanned(true);
          }}
        >
          Find beat matches
        </button>
        <button onClick={() => dialog.current?.close()}>
          Close beat planner
        </button>
      </div>
      {planned && (
        <>
          <p role="status">
            {selectedSuggestions.length} of {rows.length} move shots selected
            for alignment.
          </p>
          {!rows.some((row) => row.suggestion) && (
            <p className="hint">
              Analyze soundtrack hits, add output beats, or allow more movement
              within the shots.
            </p>
          )}
          <ul className="story-beat-plan">
            {rows.map(({ entry, suggestion, status }) => (
              <li key={entry.shot.id}>
                {suggestion ? (
                  <label>
                    <input
                      type="checkbox"
                      checked={!excluded.has(entry.shot.id)}
                      onChange={(e) => {
                        const next = new Set(excluded);
                        if (e.target.checked) next.delete(entry.shot.id);
                        else next.add(entry.shot.id);
                        setExcluded(next);
                        setAudition(false);
                      }}
                    />
                    <strong>{entry.shot.name}</strong> ·{" "}
                    {pinLabels[suggestion.event]} ·{" "}
                    {suggestion.original.toFixed(3)} →{" "}
                    {suggestion.beat.time.toFixed(3)} s
                  </label>
                ) : (
                  <span>
                    <strong>{entry.shot.name}</strong> · {status}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="button-row">
            <button
              disabled={!selectedSuggestions.length}
              aria-pressed={audition}
              onClick={() => setAudition(!audition)}
            >
              Preview beat plan
            </button>
            <button
              className="primary"
              disabled={!selectedSuggestions.length}
              onClick={() => {
                edit("Apply storyboard beat plan", (draft) =>
                  applyStoryBeatPlan(draft, selectedSuggestions),
                );
                report(
                  `${selectedSuggestions.length} storyboard cues aligned. Undo is available.`,
                );
                dialog.current?.close();
              }}
            >
              Apply selected matches
            </button>
          </div>
          {preview && (
            <StoryDraftPreview
              p={preview}
              start={0}
              assets={assets}
              audio={audio}
              fps={fps}
            />
          )}
        </>
      )}
    </dialog>
  );
}
