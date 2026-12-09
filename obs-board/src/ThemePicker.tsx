import React from "react";
import { boardFinishes, palettes, type Project, type Style } from "./model";
import { pieceImage } from "./pieces";
import { siteReferences } from "./pieceCatalog";
import { PieceVisual } from "./PieceVisual";
import type { Edit } from "./Inspector";

type Palette = keyof typeof palettes;
type Look = {
  palette: Palette;
  pieces: Style["pieceSet"];
  finish: NonNullable<Style["boardFinish"]>;
};
const looks = [
  {
    name: "Club Classic",
    palette: "Classic Blue",
    pieces: "Cburnett",
    finish: "Flat",
  },
  {
    name: "Shorts Studio",
    palette: "Broadcast Gray",
    pieces: "Neo",
    finish: "Flat",
  },
  {
    name: "Tournament Wood",
    palette: "Maple",
    pieces: "Chessnut",
    finish: "Woodgrain",
  },
  {
    name: "Night Analysis",
    palette: "Midnight",
    pieces: "RhosGFX",
    finish: "Satin",
  },
] as const satisfies readonly {
  name: string;
  palette: Palette;
  pieces: Style["pieceSet"];
  finish: NonNullable<Style["boardFinish"]>;
}[];

const creatorLooks = [
  {
    name: "Pixel Arena",
    caption: "Mint and berry pixel pieces",
    palette: "Arcade Violet",
    pieces: "Pixel Blitz",
    finish: "Flat",
  },
  {
    name: "Pocket Board",
    caption: "Minimalist pieces on peach",
    palette: "Peach Milk",
    pieces: "Kiwen Suwi",
    finish: "Flat",
  },
  {
    name: "Neon Tactics",
    caption: "Icy blue and copper 3D pieces",
    palette: "Neon Slate",
    pieces: "Ice & Ember",
    finish: "Satin",
  },
] as const satisfies readonly (Look & { name: string; caption: string })[];

function sample(palette: Palette) {
  const [light, dark] = palettes[palette];
  return {
    "--sample-light": light,
    "--sample-dark": dark,
  } as React.CSSProperties;
}

export function ThemePicker({
  project,
  edit,
}: {
  project: Project;
  edit: Edit;
}) {
  const { style } = project;
  const isPalette = (palette: Palette) => {
    const [light, dark] = palettes[palette];
    return style.light === light && style.dark === dark;
  };
  const matches = ({ palette, pieces, finish }: Look) =>
    isPalette(palette) &&
    style.pieceSet === pieces &&
    (style.boardFinish ?? "Flat") === finish;
  const apply = ({ palette, pieces, finish }: Look) => {
    const [light, dark] = palettes[palette];
    edit((draft) =>
      Object.assign(draft.style, {
        light,
        dark,
        pieceSet: pieces,
        boardFinish: finish,
      }),
    );
  };
  return (
    <>
      <section className="theme-options" aria-label="Creator looks">
        <h3>Creator looks</h3>
        <div className="creator-look-grid">
          {creatorLooks.map((look) => (
            <button
              key={look.name}
              type="button"
              className="creator-look"
              aria-pressed={matches(look)}
              onClick={() => apply(look)}
            >
              <span
                className="creator-look-preview"
                style={sample(look.palette)}
                aria-hidden="true"
              >
                {(["wN", "bQ"] as const).map((piece) => (
                  <PieceVisual
                    key={piece}
                    set={look.pieces}
                    piece={piece}
                    source={pieceImage(project, piece, look.pieces)}
                  />
                ))}
              </span>
              <strong>{look.name}</strong>
              <small>{look.caption}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="theme-options" aria-label="Board looks">
        <h3>Board looks</h3>
        <div className="theme-grid">
          {looks.map(({ name, palette, pieces, finish }) => (
            <button
              key={name}
              className="theme-option"
              aria-pressed={matches({ palette, pieces, finish })}
              onClick={() => apply({ palette, pieces, finish })}
            >
              <span
                className="theme-preview"
                style={sample(palette)}
                aria-hidden="true"
              >
                <img src={pieceImage(project, "wN", pieces)} alt="" />
                <img src={pieceImage(project, "bR", pieces)} alt="" />
              </span>
              {name}
            </button>
          ))}
        </div>
      </section>
      <details className="site-look-references">
        <summary>Site references · Take Take Take and Chess24</summary>
        <div className="site-look-grid">
          {siteReferences.map(
            ({ site, reference, url, linkLabel, look, pieces, finish }) => (
              <article className="site-look" key={site}>
                <h3>{site}</h3>
                <p className="small muted">{reference}</p>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {linkLabel}
                </a>
                <button
                  type="button"
                  className="theme-option"
                  aria-pressed={matches({ palette: look, pieces, finish })}
                  onClick={() => apply({ palette: look, pieces, finish })}
                >
                  <span
                    className="theme-preview"
                    style={sample(look)}
                    aria-hidden="true"
                  >
                    <img src={pieceImage(project, "wN", pieces)} alt="" />
                    <img src={pieceImage(project, "bR", pieces)} alt="" />
                  </span>
                  <span>
                    <strong>{look}</strong>
                    <small>Offline look · {pieces} for White</small>
                  </span>
                </button>
              </article>
            ),
          )}
        </div>
      </details>
      <section className="theme-options" aria-label="Square color presets">
        <h3>Square colors</h3>
        <div className="theme-grid">
          {(Object.keys(palettes) as Palette[]).map((name) => (
            <button
              key={name}
              className="theme-option palette-option"
              aria-pressed={isPalette(name)}
              onClick={() => {
                const [light, dark] = palettes[name];
                edit((draft) => Object.assign(draft.style, { light, dark }));
              }}
            >
              <span
                className="theme-preview"
                style={sample(name)}
                aria-hidden="true"
              />
              {name}
            </button>
          ))}
        </div>
      </section>
      <label>
        Board finish
        <select
          value={style.boardFinish ?? "Flat"}
          onChange={(event) => {
            const boardFinish = event.target.value as Style["boardFinish"];
            edit((draft) => {
              draft.style.boardFinish = boardFinish;
            });
          }}
        >
          {boardFinishes.map((finish) => (
            <option key={finish}>{finish}</option>
          ))}
        </select>
      </label>
    </>
  );
}
