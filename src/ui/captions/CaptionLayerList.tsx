import { useMemo, useState } from "react";
import type { PlaybackMode, Project } from "../../core/project";
import { compileStoryboard, presentationDuration } from "../../core/storyboard";
import { clock } from "../controls";

const pageSize = 15;

export function CaptionLayerList({
  project,
  mode,
  editCaption,
}: {
  project: Project;
  mode: PlaybackMode;
  editCaption: (id: string, time: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const layers = useMemo(() => {
    const tracks =
      mode === "storyboard"
        ? compileStoryboard(project).shots.map(({ shot, start, end }) => ({
            shotId: shot.id,
            name: shot.name,
            annotations: shot.annotations,
            start,
            end,
          }))
        : [
            {
              shotId: undefined,
              name: "",
              annotations: project.annotations,
              start: 0,
              end: presentationDuration(project, mode),
            },
          ];

    return tracks
      .flatMap(({ shotId, name, annotations, start, end }) =>
        annotations
          .filter((a) => a.kind === "caption" || a.kind === "text")
          .map((a) => ({
            a,
            shotId,
            name,
            start: start + a.start,
            seekTo: Math.max(start, Math.min(end - 0.001, start + a.start)),
          })),
      )
      .sort((a, b) => a.start - b.start);
  }, [project, mode]);

  if (!layers.length) return null;
  const search = query.trim().toLocaleLowerCase();
  const matches = layers.filter(({ a, name }) =>
    `${a.text} ${name}`.toLocaleLowerCase().includes(search),
  );
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(page, pages - 1);

  return (
    <details>
      <summary>Existing captions & text · {layers.length}</summary>
      <label className="caption-layer-search">
        Find by caption or shot
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
      </label>
      {matches.length ? (
        <ul className="caption-layer-results">
          {matches
            .slice(current * pageSize, (current + 1) * pageSize)
            .map(({ a, shotId, name, start, seekTo }) => (
              <li key={`${shotId ?? "source"}:${a.id}`}>
                <button onClick={() => editCaption(a.id, seekTo)}>
                  <small>
                    {clock(start)}
                    {name && ` · ${name}`}
                    {a.hidden && " · Hidden"}
                  </small>
                  <span>{a.text || "Empty text"}</span>
                </button>
              </li>
            ))}
        </ul>
      ) : (
        <p>No captions match your search.</p>
      )}
      {pages > 1 && (
        <div className="transcript-actions">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            Previous captions
          </button>
          <span>
            {current + 1} of {pages}
          </span>
          <button
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            Next captions
          </button>
        </div>
      )}
    </details>
  );
}
