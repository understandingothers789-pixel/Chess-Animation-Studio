import { VERSION } from "./core/project";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { Output } from "./render/Output";
import "./ui/style.css";
const role = new URLSearchParams(location.search).get("role");
document.title =
  role === "presentation"
    ? "Chess Animation Studio — Presentation"
    : `Chess Animation Studio ${VERSION}`;
createRoot(document.getElementById("root")!).render(
  role === "export" || role === "presentation" ? <Output /> : <App />,
);
import "./ui/workspace/workspace.css";

import "./ui/styles/tokens.css";
import "./ui/timeline/timeline.css";
