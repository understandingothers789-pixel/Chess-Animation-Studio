import { readFileSync, writeFileSync } from "node:fs";

const [version, repository] = process.argv.slice(2);
const base = `https://github.com/${repository}`;
const filename = `Chess-Animation-Studio-${version}-Windows-x64.zip`;
const asset = `${base}/releases/download/studio-v${version}/${filename}`;
const downloads = "## Windows downloads\n\n";
const history = "## Version history\n\n";
let readme = readFileSync("README.md", "utf8").replaceAll("\r\n", "\n");
const notes = readFileSync(`docs/releases/${version}.md`, "utf8")
  .replaceAll("\r\n", "\n")
  .trim();

if (!readme.includes(downloads) || !readme.includes(history))
  throw new Error("README release sections are missing.");

readme = readme.replace(
  /^# Chess Animation Studio · \d+\.\d+\.\d+$/m,
  `# Chess Animation Studio · ${version}`,
);
if (!readme.includes(`${asset}?download=1`)) {
  const entry =
    `**[Download Chess Animation Studio ${version} for Windows (x64)](${asset}?download=1).** ` +
    `[SHA-256 checksum](${asset}.sha256)\n\n`;
  readme = readme.replace(downloads, downloads + entry);
}
if (
  !new RegExp(`<summary>${version.replaceAll(".", "\\.")}(?:<| )`).test(readme)
) {
  const changes = notes
    .replace(/^# .*\n+/, "")
    .replaceAll("](../", "](docs/")
    .replace(/^## /gm, "#### ");
  const firstEntry = readme.indexOf("<details>", readme.indexOf(history));
  if (firstEntry < 0) throw new Error("README version entries are missing.");
  const entry = `<details>\n<summary>${version}</summary>\n\n${changes}\n\n</details>\n\n`;
  readme = readme.slice(0, firstEntry) + entry + readme.slice(firstEntry);
}
writeFileSync("README.md", readme);
