import { useEffect, useState } from "react";
import { sizes, type PlaybackMode, type Project } from "../../core/project";
import type { ThumbnailPort } from "../storyboard/thumbnails";

export function CaptionFramePreview({
  project,
  mode,
  time,
  playing,
  port,
  revision,
}: {
  project: Project;
  mode: PlaybackMode;
  time: number;
  playing: boolean;
  port: ThumbnailPort;
  revision: number;
}) {
  const [image, setImage] = useState<string | null>(null);
  // Keep playback responsive while still showing word movement. Scrubbing and
  // paused playback use the exact playhead time.
  const frame = playing ? Math.floor(time * 8) / 8 : time;
  const [width, height] = sizes[project.format];
  useEffect(() => {
    const request = requestAnimationFrame(() => {
      const scale = Math.min(340 / width, 400 / height);
      try {
        setImage(
          port.current?.(
            project,
            frame,
            Math.round(width * scale),
            Math.round(height * scale),
            mode,
          ) ?? null,
        );
      } catch {
        setImage(null);
      }
    });
    return () => cancelAnimationFrame(request);
  }, [project, frame, width, height, port, revision, mode]);
  return (
    <div
      className="caption-frame"
      style={{
        aspectRatio: `${width} / ${height}`,
        maxWidth: `calc(min(43vh, 400px) * ${width / height})`,
      }}
    >
      {image ? (
        <img src={image} alt="Rendered composition at the caption playhead" />
      ) : (
        <span role="status">Preparing preview…</span>
      )}
    </div>
  );
}
