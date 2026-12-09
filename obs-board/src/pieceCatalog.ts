import type { PieceSet } from "./pieces";
import { isDepthSet, isFullDepthSet } from "./depthPieces";
import type { palettes, Style } from "./model";

const lichess =
  "https://github.com/lichess-org/lila/tree/63b61af64fcb1e58e0f35c0c742b242ed22d58f3/public/piece/";
type ArtworkCredit = { site: string; credit: string; source?: string };

export const artworkCredit: Record<PieceSet, ArtworkCredit> = {
  Neo: {
    site: "Chess.com",
    credit:
      "Chess.com Neo artwork. Source link opens the copy used by this project.",
    source:
      "https://github.com/GiorgioMegrelli/chess.com-boards-and-pieces/tree/master/pieces/neo",
  },
  Cburnett: {
    site: "Lichess",
    credit: "Colin M. L. Burnett · GPL-2.0-or-later",
    source: lichess + "cburnett",
  },
  Merida: {
    site: "Lichess",
    credit:
      "Armando Hernández Marroquín, shaded by Felix Kling · GPL-2.0-or-later",
    source: lichess + "merida",
  },
  Chessnut: {
    site: "Lichess",
    credit: "Alexis Luengas · Apache 2.0",
    source: "https://github.com/LexLuengas/chessnut-pieces",
  },
  Fantasy: {
    site: "Lichess",
    credit: "Maurizio Monge · MIT",
    source: "https://github.com/maurimo/chess-art/tree/main/fantasy",
  },
  RhosGFX: {
    site: "Lichess",
    credit: "RhosGFX · CC0 1.0 Universal",
    source: lichess + "rhosgfx",
  },
  Spatial: {
    site: "Lichess",
    credit: "Maurizio Monge · MIT",
    source: lichess + "spatial",
  },
  Firi: {
    site: "PyChess Variants",
    credit: "James Faure · CC BY 4.0",
    source:
      "https://github.com/pychess/pychess-variants/tree/2d9d7a12b5628ac240f9a61b7a3325cf08447355/static/images/pieces/firi",
  },
  "Kiwen Suwi": {
    site: "Lichess",
    credit: "neverRare · CC BY 4.0",
    source:
      "https://github.com/neverRare/kiwen-suwi/tree/7e8f3e473f43474baeebed01e76f054cb06c0100",
  },
  "Pixel Blitz": {
    site: "OBS Chess Board",
    credit: "Original OBS Chess Board pixel artwork.",
  },
  "Studio Ink": {
    site: "OBS Chess Board",
    credit: "Original OBS Chess Board illustrated mesh.",
  },
  "Tactics Rim": {
    site: "OBS Chess Board",
    credit: "Original OBS Chess Board illustrated mesh.",
  },
  "Staunton 3D": {
    site: "OBS Chess Board",
    credit: "Original OBS Chess Board sculpted Staunton meshes.",
  },
  "Ice & Ember": {
    site: "OBS Chess Board",
    credit: "Original glazes on the OBS Chess Board Staunton meshes.",
  },
  Custom: {
    site: "Local import",
    credit: "Artwork supplied with this project.",
  },
};

export const pieceDimension = (set: PieceSet) =>
  isFullDepthSet(set) ? "3D" : isDepthSet(set) ? "2.5D" : "2D";

const chess24 =
  "https://github.com/orklann/chess24/tree/e16ff38bfa26042d3e7c5733e973434c35b4a59e";

export const siteReferences = [
  {
    site: "Take Take Take",
    reference: "iOS board screenshot from the SNSE companion project.",
    url: "https://github.com/srikanthamsa/snse/blob/aa777cbd4535779c35f96cbe7a846473cc2ccc0a/Resources/Fixtures/taketaketake-start.png",
    linkLabel: "View Take Take Take screenshot",
    look: "Broadcast Lavender",
    pieces: "Cburnett",
    finish: "Flat",
  },
  {
    site: "Chess24",
    reference:
      "Community archive of a Chess24-style walnut board and twelve pieces.",
    url: chess24,
    linkLabel: "View Chess24 community artwork archive",
    look: "Archive Walnut",
    pieces: "Spatial",
    finish: "Woodgrain",
  },
] as const satisfies readonly {
  site: string;
  reference: string;
  url: string;
  linkLabel: string;
  look: keyof typeof palettes;
  pieces: PieceSet;
  finish: NonNullable<Style["boardFinish"]>;
}[];
