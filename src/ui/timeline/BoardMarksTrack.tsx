import { boardMarkSegments } from "../../core/boardMarkSegments";
import { useMemo } from "react";
import { isBoardMark } from "../../core/annotations";
import { activeBeats, outputBeats } from "../../core/beatMarkers";
import type { PlaybackMode, Project } from "../../core/project";
import { compileStoryboard } from "../../core/storyboard";
import type { Edit } from "../state";
import { AnnotationRegion } from "./AnnotationRegion";

export function BoardMarksTrack({
  project,
  mode,
  time,
  end,
  edit,
  seek,
  select,
}: {
  project: Project;
  mode: PlaybackMode;
  time: number;
  end: number;
  edit: Edit;
  seek: (time: number) => void;
  select: (id: string) => void;
}) {
  const { rows, beats } = useMemo(() => {
    const groups =
      mode === "storyboard"
        ? compileStoryboard(project).shots.map(({ shot, start }) => ({
            layers: shot.annotations,
            offset: start,
            limit: shot.duration,
            shotId: shot.id,
          }))
        : [
            {
              layers: project.annotations,
              offset: 0,
              limit: 86400,
              shotId: undefined,
            },
          ];
    const rows = groups.flatMap(({ layers, ...group }) =>
      layers
        .filter((mark) => isBoardMark(mark.kind))
        .map((mark) => ({ mark, ...group })),
    );
    return {
      rows,
      beats: (mode === "storyboard"
        ? outputBeats(project)
        : activeBeats(project)
      ).filter((beat) => beat.enabled && beat.time <= end),
    };
  }, [project, mode, end]);
  const moveSegments = useMemo(
    () => boardMarkSegments(project, mode),
    [project, mode],
  );
  const beatTimes = useMemo(() => beats.map((beat) => beat.time), [beats]);
  const pixels = Math.max(56, Math.min(150, 640 / Math.max(end, 1)));
  const laneEnds: number[] = [];
  const clips = [...rows]
    .sort((a, b) => a.offset + a.mark.start - b.offset - b.mark.start)
    .map((row) => {
      const start = (row.offset + row.mark.start) * pixels;
      const available = laneEnds.findIndex((end) => end <= start);
      const slot = available < 0 ? laneEnds.length : available;
      laneEnds[slot] =
        start + Math.max(24, (row.mark.end - row.mark.start) * pixels);
      return { ...row, slot };
    });
  return (
    <section className="board-marks-track" aria-label="Board marks track">
      <strong>Board marks</strong>
      {!rows.length && (
        <small>Draw a mark on the preview to add a timed clip.</small>
      )}
      {
        <div className="board-marks-scroll">
          <div
            className="annotation-track board-marks-time"
            style={{
              height: 18 + Math.max(1, laneEnds.length) * 26,
              width:
                pixels *
                rows.reduce(
                  (latest, { offset, mark }) =>
                    Math.max(latest, offset + mark.end),
                  end,
                ),
            }}
          >
            {moveSegments.map(({ start, end, name }, index) => (
              <div
                className="board-mark-move"
                key={index}
                title={name}
                style={{ left: start * pixels, width: (end - start) * pixels }}
              >
                {name}
              </div>
            ))}
            {beats.map((beat) => (
              <i
                key={beat.id}
                className="board-mark-beat"
                style={{ left: beat.time * pixels }}
              />
            ))}
            <i
              className="board-mark-playhead"
              style={{ left: time * pixels }}
            />
            {clips.map(({ mark, offset, limit, shotId, slot }) => {
              const markEdit: Edit = shotId
                ? Object.assign(
                    (label: string, change: (p: Project) => void) =>
                      edit.shot?.(label, shotId, (shot) =>
                        change({ ...project, annotations: shot.annotations }),
                      ),
                    { begin: edit.begin, end: edit.end },
                  )
                : edit;
              return (
                <AnnotationRegion
                  key={shotId + mark.id}
                  top={18 + slot * 26}
                  a={mark}
                  pixels={pixels}
                  snap
                  seek={seek}
                  edit={markEdit}
                  offset={offset}
                  limit={limit}
                  beatTimes={beatTimes}
                  onSelect={() => select(mark.id)}
                />
              );
            })}
          </div>
        </div>
      }
    </section>
  );
}
