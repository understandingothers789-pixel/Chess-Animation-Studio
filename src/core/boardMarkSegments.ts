import type { PlaybackMode, Project } from "./project";
import { compileStoryboard } from "./storyboard";
import { compileTimeline } from "./timeline";

export function boardMarkSegments(project: Project, mode: PlaybackMode) {
  if (mode === "source")
    return compileTimeline(project).segments.map(({ start, end }, i) => ({
      start,
      end,
      name: project.moves[i].san,
    }));
  return compileStoryboard(project).shots.flatMap((entry) => {
    const { shot, start, end, sourceStart, sourceEnd } = entry;
    if (entry.issue || shot.kind !== "move-range")
      return [{ start, end, name: shot.name }];
    const active = shot.duration - shot.preHold - shot.postHold;
    const mapTime = (at: number) =>
      start +
      shot.preHold +
      ((at - sourceStart) / (sourceEnd - sourceStart)) * active;
    return entry.sourceTimeline.segments
      .slice(entry.startIndex, entry.endIndex + 1)
      .flatMap((segment, index) => {
        if (segment.end <= sourceStart || segment.start >= sourceEnd) return [];
        return [
          {
            start:
              segment.start <= sourceStart ? start : mapTime(segment.start),
            end: segment.end >= sourceEnd ? end : mapTime(segment.end),
            name: entry.sourceProject.moves[entry.startIndex + index].san,
          },
        ];
      });
  });
}
