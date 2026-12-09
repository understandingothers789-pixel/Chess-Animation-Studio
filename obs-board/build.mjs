import { build } from "esbuild";
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pixelArtwork } from "./pixel-artwork.mjs";
const directory = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(directory);
const artwork = { "Pixel Blitz": pixelArtwork() };
for (const [name, folder, extension] of [
  ["Neo", "neo", ".png"],
  ["Cburnett", "cburnett", ".svg"],
  ["Merida", "merida", ".svg"],
  ["Chessnut", "chessnut", ".svg"],
  ["Fantasy", "fantasy", ".svg"],
  ["RhosGFX", "rhosgfx", ".svg"],
  ["Spatial", "spatial", ".svg"],
  ["Firi", "firi", ".svg"],
  ["Kiwen Suwi", "kiwen-suwi", ".svg"],
]) {
  const source = path.join(root, "public/pieces", folder);
  artwork[name] = {};
  for (const file of await readdir(source)) {
    if (!/^[wb][KQRBNP]\.(svg|png)$/.test(file) || !file.endsWith(extension))
      continue;
    artwork[name][path.basename(file, extension)] =
      (extension === ".png"
        ? "data:image/png;base64,"
        : "data:image/svg+xml;base64,") +
      (await readFile(path.join(source, file))).toString("base64");
  }
  if (Object.keys(artwork[name]).length !== 12)
    throw Error(`Expected twelve pieces for ${name}.`);
}
const sample =
  "data:image/gif;base64," +
  (await readFile(path.join(directory, "fork.gif"))).toString("base64");
const reactionFolder = path.join(directory, "reactions");
const reactionInfo = JSON.parse(
  await readFile(path.join(reactionFolder, "index.json"), "utf8"),
);
const reactions = await Promise.all(
  reactionInfo.map(async ({ caption, color, ...info }) => ({
    ...info,
    gif:
      "data:image/gif;base64," +
      (await readFile(path.join(reactionFolder, info.id + ".gif"))).toString(
        "base64",
      ),
    poster:
      "data:image/webp;base64," +
      (await readFile(path.join(reactionFolder, info.id + ".webp"))).toString(
        "base64",
      ),
  })),
);
const { outputFiles } = await build({
  entryPoints: [path.join(directory, "src/main.tsx")],
  bundle: true,
  write: false,
  minify: true,
  target: "chrome110",
  platform: "browser",
  format: "iife",
  define: {
    BUILTIN_PIECES: JSON.stringify(artwork),
    EXAMPLE_GIF: JSON.stringify(sample),
    BUILTIN_REACTIONS: JSON.stringify(reactions),
    "process.env.NODE_ENV": '"production"',
  },
  legalComments: "inline",
});
const style = await readFile(path.join(directory, "src/styles.css"), "utf8");
const noticePaths = [
  "docs/licenses/CBURNETT-NOTICE.txt",
  "docs/licenses/NIBBLER-PIECES-NOTICE.txt",
  "docs/licenses/CBURNETT-GPL-2.0-or-later.txt",
  "docs/licenses/MERIDA-GPL-2.0-or-later.txt",
  "docs/licenses/CHESSNUT-APACHE-2.0.txt",
  "docs/licenses/FANTASY-MIT.txt",
  "docs/licenses/FIRI-CC-BY-4.0.txt",
  "docs/THIRD_PARTY.md",
  "obs-board/NEO-ARTWORK-NOTICE.txt",
  "obs-board/PIECE-ARTWORK-NOTICE.txt",
  "node_modules/react/LICENSE",
  "node_modules/react-dom/LICENSE",
  "node_modules/three/LICENSE",
  "node_modules/zod/LICENSE",
];
const notices = (
  await Promise.all(
    noticePaths.map((file) => readFile(path.join(root, file), "utf8")),
  )
).join("\n\n");
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:">
<title>OBS Chess Board</title>
<style>${style}</style>
</head>
<body>
<div id="app"></div>
<script>${outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
<!--
${notices.replace(/--/g, "—").replace(/[ \t]+$/gm, "")}
-->
</body>
</html>
`;
const output = path.join(directory, "obs-chess-board.html");
const content = html.replace(/^[ \t]+$/gm, "");
await writeFile(output, content);
console.log(`Built ${output} (${Buffer.byteLength(content)} bytes)`);
