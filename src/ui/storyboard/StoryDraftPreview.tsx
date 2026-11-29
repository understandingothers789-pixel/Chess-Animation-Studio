import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { beatEventTime } from "../../core/beatPins";
import type { Project } from "../../core/project";
import { compileStoryboard } from "../../core/storyboard";
import { GraphicsSession } from "../../render/GraphicsSession";
import type { AudioPlayer } from "../audio";

export function StoryDraftPreview({
  p,
  start,
  assets,
  audio,
  fps,
}: {
  p: Project;
  start: number;
  assets: Record<string, string>;
  audio: AudioPlayer | null;
  fps: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const session = useRef<GraphicsSession | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [time, setTime] = useState(start);
  const [playing, setPlaying] = useState(false);
  const timeRef = useRef(start);
  const raf = useRef(0);
  const request = useRef(0);
  const story = compileStoryboard(p);
  const span = story.duration - start;
  const pause = useCallback(() => {
    request.current++;
    cancelAnimationFrame(raf.current);
    audio?.stop();
    setPlaying(false);
  }, [audio]);
  useEffect(() => {
    const graphics = new GraphicsSession();
    session.current = graphics;
    setReady(false);
    setError("");
    void graphics
      .reload(host.current!, assets)
      .then((scene) => {
        if (scene && session.current === graphics) setReady(true);
      })
      .catch((err) => {
        if (session.current === graphics) setError(String(err.message ?? err));
      });
    return () => {
      session.current = null;
      pause();
      graphics.dispose();
    };
  }, [assets, pause]);

  const render = useCallback(
    (at: number) => {
      const [width, height] =
        p.format === "landscape"
          ? [416, 234]
          : p.format === "square"
            ? [304, 304]
            : [234, 416];
      try {
        session.current?.scene?.render(
          p,
          at,
          width,
          height,
          p.format,
          "storyboard",
        );
      } catch (err) {
        pause();
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [p, pause],
  );

  useEffect(() => {
    if (ready && !playing) render(timeRef.current);
  }, [ready, render, playing]);
  const seek = (at: number) => {
    pause();
    timeRef.current = at;
    setTime(at);
    if (ready) render(at);
  };

  const cues = useMemo(
    () =>
      story.shots
        .filter((entry) => entry.start >= start - 1e-8)
        .flatMap((entry) => {
          const result = [
            { key: entry.shot.id, name: entry.shot.name, time: entry.start },
          ];
          const step = entry.sourceGame.steps[entry.startIndex];
          if (entry.shot.kind !== "move-range" || entry.issue || !step)
            return result;
          const pin = entry.shot.beatPin;
          const index = pin
            ? entry.sourceGame.steps.findIndex(
                ({ move }) => move.id === pin.moveId,
              )
            : entry.startIndex;
          const cue = entry.sourceGame.steps[index];
          const segment = entry.sourceTimeline.segments[index];
          if (!cue || !segment) return result;
          const at = beatEventTime(
            entry.sourceProject,
            cue.move.effect,
            segment.depart,
            pin?.event ?? "landing",
          );
          if (
            at !== undefined &&
            at >= entry.sourceStart &&
            at < entry.sourceEnd
          ) {
            const fraction =
              (at - entry.sourceStart) / (entry.sourceEnd - entry.sourceStart);
            result.push({
              key: entry.shot.id + "-cue",
              name: entry.shot.name + (pin ? " · Beat cue" : " · Landing"),
              time:
                entry.start +
                entry.shot.preHold +
                fraction *
                  (entry.shot.duration -
                    entry.shot.preHold -
                    entry.shot.postHold),
            });
          }
          return result;
        }),
    [story, start],
  );

  const play = async () => {
    if (playing) {
      pause();
      return;
    }
    const from =
      timeRef.current >= story.duration - 0.01 ? start : timeRef.current;
    const run = ++request.current;
    setPlaying(true);
    try {
      const origin = audio
        ? await audio.play(p, from, "storyboard")
        : performance.now();
      if (run !== request.current) return;
      if (origin === null) {
        pause();
        return;
      }
      const tick = () => {
        if (run !== request.current) return;
        const at = Math.min(
          story.duration,
          from + Math.max(0, performance.now() - origin) / 1000,
        );
        const frameTime = from + Math.floor((at - from) * fps + 1e-7) / fps;
        timeRef.current = at;
        setTime(at);
        render(frameTime);
        audio?.updateMusic(p, at);
        if (run !== request.current) return;
        if (at < story.duration) raf.current = requestAnimationFrame(tick);
        else pause();
      };
      raf.current = requestAnimationFrame(tick);
    } catch (err) {
      if (run !== request.current) return;
      pause();
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <section
      className="story-draft-preview"
      aria-label="Live storyboard preview"
    >
      <div
        ref={host}
        className="story-draft-canvas"
        role="img"
        aria-label="Rendered storyboard draft"
      />
      {error && <p role="alert">{error}</p>}
      <div className="story-draft-transport">
        <div className="button-row">
          <button
            disabled={!ready || !!error || span <= 0}
            onClick={() => void play()}
          >
            {playing ? "Pause draft" : "Play draft"}
          </button>
          <output>
            {(time - start).toFixed(2)} / {span.toFixed(2)} s
          </output>
        </div>
        <input
          type="range"
          aria-label="Seek storyboard draft"
          min={start}
          max={story.duration}
          step="any"
          value={time}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <div
          className="button-row story-draft-cues"
          aria-label="Draft checkpoints"
        >
          {cues.map((cue) => (
            <button key={cue.key} onClick={() => seek(cue.time)}>
              {cue.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
