import React, { useState } from "react";
import { overlayPlacementLabel, type Overlay } from "./model";

export type Reaction = {
  id: string;
  name: string;
  description: string;
  phase: Overlay["phase"];
  square: Overlay["square"];
  gif: string;
  poster: string;
};
declare const BUILTIN_REACTIONS: Reaction[];

export function ReactionPicker({ add }: { add: (reaction: Reaction) => void }) {
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <details
      className="reaction-picker"
      onToggle={(event) => {
        if (event.currentTarget.open)
          event.currentTarget.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary>Browse reaction GIFs</summary>
      <div className="reaction-grid">
        {BUILTIN_REACTIONS.map((reaction) => (
          <button
            key={reaction.id}
            type="button"
            className="reaction-card"
            aria-label={`Add ${reaction.name} GIF`}
            title={reaction.description}
            onClick={() => add(reaction)}
            onPointerEnter={(event) => {
              if (
                event.pointerType === "mouse" &&
                !matchMedia("(prefers-reduced-motion: reduce)").matches
              )
                setHovered(reaction.id);
            }}
            onPointerLeave={() => setHovered(null)}
          >
            <img
              src={hovered === reaction.id ? reaction.gif : reaction.poster}
              alt=""
            />
            <span>
              <strong>{reaction.name}</strong>
              <small>{overlayPlacementLabel(reaction.square)}</small>
            </span>
          </button>
        ))}
      </div>
    </details>
  );
}
