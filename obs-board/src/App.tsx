import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { type Frame } from "./Board";
import { CaptionedBoard } from "./CaptionedBoard";
import {
  applyMoveLook,
  carryMoveLooks,
  lookUsesAsset,
  pruneLookMedia,
  saveMoveLook,
} from "./moveLooks";
import {
  applyCaptureProject,
  diffCaptureProject,
  heartbeatMs,
  missedHeartbeatLimit,
  rememberCapture,
  rememberedCapture,
  type CaptureProjectUpdate,
} from "./captureSession";
import { restoreDraft, saveDraft, type DraftWriteState } from "./draftStore";
import {
  activeClip,
  playbackNow,
  recordingRange,
  retimeTransport,
  timed,
  type Clip,
  type Transport,
} from "./playback";
import { MoveTimeline } from "./MoveTimeline";
import { MarkToolbar, type BoardTool } from "./MarkToolbar";
import { RecordRange } from "./RecordRange";
import { Inspector, seconds } from "./Inspector";
import { ShortsPanel } from "./ShortsPanel";
import { MoveList } from "./MoveList";
import { pieceImage, pieceSetFor, pieceSetLabel } from "./pieces";
import { PieceArtPicker } from "./PieceArtPicker";
import { PieceVisual } from "./PieceVisual";
import { PositionEditor } from "./PositionEditor";
import { ThemePicker } from "./ThemePicker";
import {
  appendMove,
  clipDuration,
  continuation,
  defaultStyle,
  exportPgn,
  makeMark,
  markColors,
  markCorners,
  newFromPgn,
  newId,
  newMotion,
  newProject,
  openProject,
  pathTo,
  phaseStart,
  pieceSets,
  readAsset,
  timeline,
  validateMemeHold,
  type Mark,
  type MoveInput,
  type Node,
  type Project,
  type Square,
  type Style,
  type Shorts,
} from "./model";

declare const EXAMPLE_GIF: string;
type Display = { project: Project; transport: Transport | null; hint: boolean };
type CaptureUpdate = Pick<Display, "transport" | "hint"> & {
  project: CaptureProjectUpdate;
};
type CaptureWindow = {
  window: Window;
  session: string;
  ready: boolean;
  canPatchNodes?: boolean;
  lastProject?: Project;
  missedHeartbeats: number;
};

function knightFork() {
  return newFromPgn(
    '[Event "The knight fork"]\n[SetUp "1"]\n[FEN "4q1k1/5p1p/8/7N/8/8/5PPP/6K1 w - - 0 1"]\n\n1. Nf6+ Kh8 2. Nxe8 *',
  );
}

function timedPuzzle() {
  const p = knightFork();
  p.title = "Win the queen";
  p.style = {
    ...p.style,
    light: "#f6f6f6",
    dark: "#858585",
    coordinates: false,
    pieceSet: "Neo",
    captionLayout: "bands",
  };
  const [start, fork, reply, capture] = p.nodes;
  const question = "White to move. Can you win the queen?";
  start.captions = { top: question, bottom: "", timing: "whole" };
  fork.motion = {
    ...newMotion("Flip"),
    before: 0,
    travel: 700,
    shorts: {
      countdown: 3,
      question,
      comet: true,
      lines: true,
      badge: "!",
      revealMs: 1800,
    },
  };
  fork.captions = {
    top: "Nf6+  ·  A knight fork",
    bottom: "One knight attacks the king and queen.",
    timing: "landing",
  };
  reply.motion = { ...newMotion(), before: 90, travel: 360, after: 850 };
  reply.captions = {
    top: "The king has to move.",
    bottom: "The queen is still under attack.",
    timing: "whole",
  };
  capture.motion = {
    ...newMotion("Soft landing"),
    before: 100,
    travel: 500,
    after: 1600,
    follow: "Capture sparks",
    followDuration: 650,
    shorts: { comet: true },
  };
  capture.captions = {
    top: "Nxe8  ·  The queen falls",
    bottom: "Look for checks with a second target.",
    timing: "landing",
  };
  return p;
}

function example() {
  const p = knightFork();
  const first = p.nodes[1];
  first.motion = {
    ...newMotion("Flip"),
    before: 720,
    after: 1250,
    follow: "Target ring",
  };
  first.marks = [
    { ...makeMark("arrow", "h5", "f6"), phase: "Before move" },
    { ...makeMark("fill", "f6"), color: "#55d9bc" },
  ];
  p.nodes[2].motion.after = 750;
  p.nodes[3].motion = {
    ...newMotion("Soft landing"),
    follow: "Pulse",
    after: 1100,
  };
  p.assets = [{ id: "fork-gif", name: "Fork example.gif", data: EXAMPLE_GIF }];
  first.overlays = [
    {
      id: newId(),
      asset: "fork-gif",
      square: "start",
      phase: "Before move",
      offset: 0,
      duration: 440,
      fade: 60,
      fit: "cover",
      mode: "replace",
      loop: false,
    },
  ];
  return p;
}

function usePlaybackClock(
  playback: Transport | null | undefined,
  interval = 0,
) {
  const [clock, setClock] = useState<{ playback: Transport; now: number }>();
  useEffect(() => {
    if (!playback || playback.epoch === null) return;
    let next = 0;
    const tick = () => {
      const current = playbackNow();
      setClock({ playback, now: current });
      if (timed(playback, current) < playback.to)
        next = interval
          ? window.setTimeout(tick, interval)
          : requestAnimationFrame(tick);
    };
    tick();
    return () => {
      if (interval) clearTimeout(next);
      else cancelAnimationFrame(next);
    };
  }, [playback, interval]);
  const at = playback
    ? timed(playback, clock?.playback === playback ? clock?.now : undefined)
    : 0;
  return {
    at,
    playing: !!playback && playback.epoch !== null && at < playback.to,
  };
}

function useDisplay(display: Display | null, clips: Clip[]) {
  const playback = display?.transport;
  const { at, playing } = usePlaybackClock(playback);
  const active = playback ? activeClip(clips, playback, at) : undefined;
  const frame: Frame = {
    selected: display?.project.selected ?? "",
    hint: display?.hint && !active,
  };
  if (active && playback)
    frame.clip = {
      id: active.node.id,
      time: at - active.start,
      run: playback.run,
      playing,
    };
  return { frame, at, playing };
}

const LiveBoard = memo(function LiveBoard({
  display,
  clips,
  interactive,
  showBounds,
  ...props
}: Omit<ComponentProps<typeof CaptionedBoard>, "project" | "frame"> & {
  display: Display;
  clips: Clip[];
}) {
  const { frame, playing } = useDisplay(display, clips);
  return (
    <CaptionedBoard
      {...props}
      project={display.project}
      frame={frame}
      interactive={interactive && (!playing || props.pickSquare)}
      showBounds={showBounds && !playing}
    />
  );
});

function Capture({ session }: { session: string }) {
  const [display, setDisplay] = useState<Display | null>(null);
  const [connection, setConnection] = useState<
    "waiting" | "connected" | "disconnected"
  >("waiting");
  const project = display?.project;
  const clips = useMemo(
    () => (project ? timeline(pathTo(project)) : []),
    [project?.nodes, project?.line],
  );
  const { frame, at, playing } = useDisplay(
    connection === "connected" ? display : null,
    clips,
  );
  useEffect(() => {
    let missed = 0;
    document.title = "OBS Chess Board — Capture";
    document.body.classList.add("capture");
    const receiver = (event: MessageEvent) => {
      if (event.source !== window.opener || event.data?.session !== session)
        return;
      if (event.data.type === "obs-board-alive") {
        missed = 0;
        return;
      }
      if (event.data.type !== "obs-board-state") return;
      const update = event.data.update as CaptureUpdate | undefined;
      if (!update) return;
      missed = 0;
      setConnection("connected");
      const { project, ...state } = update;
      setDisplay((previous) => {
        const next = applyCaptureProject(previous?.project, project);
        return next ? { ...state, project: next } : previous;
      });
    };
    const sendStatus = (type: "obs-board-ready" | "obs-board-heartbeat") =>
      window.opener.postMessage({ type, session, canPatchNodes: true }, "*");
    const checkConnection = () => {
      if (!window.opener || window.opener.closed) {
        setConnection("disconnected");
        return;
      }
      if (++missed >= missedHeartbeatLimit) {
        setConnection("disconnected");
        sendStatus("obs-board-ready");
      } else sendStatus("obs-board-heartbeat");
    };
    window.addEventListener("message", receiver);
    if (window.opener && !window.opener.closed) sendStatus("obs-board-ready");
    else setConnection("disconnected");
    const heartbeat = window.setInterval(checkConnection, heartbeatMs);
    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener("message", receiver);
    };
  }, [session]);
  return (
    <main
      className="capture-stage"
      data-playing={playing}
      data-time-ms={at}
      data-playback-rate={display?.transport?.rate ?? 1}
      data-connection-state={connection}
    >
      {display && connection === "connected" ? (
        <CaptionedBoard
          project={display.project}
          frame={frame}
          onWheelStep={
            display.project.line !== display.project.root
              ? (direction) =>
                  window.opener?.postMessage(
                    { type: "obs-board-step", session, direction },
                    "*",
                  )
              : undefined
          }
        />
      ) : (
        <p role="status" className="capture-message">
          {connection === "disconnected"
            ? "Capture disconnected. Reopen it from the board editor."
            : "Waiting for the board editor…"}
        </p>
      )}
    </main>
  );
}

function Dialog({
  title,
  children,
  close,
  onOpen,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  onOpen?: (dialog: HTMLDialogElement) => void;
}) {
  const host = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = host.current;
    if (!dialog) return;
    dialog.showModal();
    onOpen?.(dialog);
  }, []);
  return (
    <dialog
      ref={host}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button onClick={close}>Close</button>
      </header>
      {children}
    </dialog>
  );
}

function download(filename: string, content: string, type: string) {
  const objectUrl = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.download = filename;
  link.href = objectUrl;
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function App() {
  const session = new URLSearchParams(location.hash.slice(1)).get("capture");
  return session ? <Capture session={session} /> : <Editor />;
}

// Editor actions stay stable for memoized panels, while events use current state.
function useStableAction<Args extends unknown[], Result>(
  action: (...args: Args) => Result,
) {
  const latest = useRef(action);
  latest.current = action;
  return useCallback((...args: Args) => latest.current(...args), []);
}

function Editor() {
  const [project, setProject] = useState(example);
  const projectRef = useRef(project);
  const [past, setPast] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const [dirty, setDirty] = useState(false);
  const [draftState, setDraftState] = useState<
    "loading" | "idle" | DraftWriteState
  >("loading");
  const restoring = useRef(true);
  useEffect(() => {
    const initial = projectRef.current;
    let active = true;
    void restoreDraft().then(
      (draft) => {
        if (!active) return;
        restoring.current = false;
        if (draft && projectRef.current === initial) {
          projectRef.current = draft.project;
          setProject(draft.project);
          setDirty(draft.dirty);
          setStatus(
            draft.dirty
              ? "Recovered unsaved changes from this browser."
              : "Reopened the last project.",
          );
          setDraftState("saved");
        } else setDraftState("idle");
      },
      () => {
        if (!active) return;
        restoring.current = false;
        setDraftState("unavailable");
      },
    );
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (
      !dirty ||
      (draftState !== "saving" &&
        draftState !== "unavailable" &&
        draftState !== "conflict")
    )
      return;
    const protectDraft = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protectDraft);
    return () => window.removeEventListener("beforeunload", protectDraft);
  }, [dirty, draftState]);
  const [anchorOverlay, setAnchorOverlay] = useState<string | null>(null);
  const [inspectedOverlay, setInspectedOverlay] = useState<string>();
  const [rangeOpen, setRangeOpen] = useState(false);
  const [tool, setTool] = useState<BoardTool>("move");
  const [markColor, setMarkColor] = useState<string>(markColors.Gold);
  const [squareStyle, setSquareStyle] = useState<"fill" | "box">("fill");
  const [selected, setSelected] = useState<Square | null>(null);
  const [transport, setTransport] = useState<Transport | null>(null);
  const run = useRef(0);
  const [status, setStatus] = useState(
    "Select a square to move a piece, or right-drag to mark the board.",
  );
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<
    "import" | "position" | "appearance" | "copy-fen" | null
  >(null);
  const [sourceText, setSourceText] = useState("");
  const [fenToCopy, setFenToCopy] = useState("");
  const [picker, setPicker] = useState<MoveInput | null>(null);
  const [boardOnly, setBoardOnly] = useState(false);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(() => !!rememberedCapture());
  const [hint, setHint] = useState(false);
  const [puzzleMode, setPuzzleMode] = useState(false);
  const capture = useRef<CaptureWindow | null>(null);
  const captureStep = useRef<((direction: -1 | 1) => void) | undefined>(
    undefined,
  );
  const [tab, setTab] = useState<"line" | "layer">("line");
  const [previewSize, setPreviewSize] = useState(43);
  const [panelSide, setPanelSide] = useState<"left" | "right">(() => {
    try {
      return localStorage.getItem("obs-board-panel-side") === "left"
        ? "left"
        : "right";
    } catch {
      return "right";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("obs-board-panel-side", panelSide);
    } catch {
      // Local files can run with browser storage disabled.
    }
  }, [panelSide]);
  const clipboard = useRef<Mark[]>([]);
  const projectOpenRequest = useRef(0);
  const projectFile = useRef<HTMLInputElement>(null);
  const piecePackRequest = useRef(0);
  const line = useMemo(() => pathTo(project), [project.nodes, project.line]);
  const clips = useMemo(() => timeline(line), [line]);
  const total = clips.at(-1)?.end ?? 0;
  const node = useMemo(
    () =>
      project.nodes.find((item) => item.id === project.selected) ??
      project.nodes[0],
    [project.nodes, project.selected],
  );
  const index = line.indexOf(node);
  const display = useMemo(
    () => ({ project, transport, hint }),
    [project, transport, hint],
  );
  const displayRef = useRef(display);
  displayRef.current = display;
  const { at, playing } = usePlaybackClock(transport, 100);
  const clip = index > 0 ? clips[index - 1] : undefined;
  const moveGame = useMemo(() => new Chess(node.fen), [node.fen]);
  const legal = useMemo(
    () =>
      selected
        ? moveGame
            .moves({ square: selected, verbose: true })
            .map((move) => move.to)
        : [],
    [moveGame, selected],
  );

  const send = () => {
    const target = capture.current;
    if (!target?.ready || target.window.closed || restoring.current) return;
    const { project, transport, hint } = displayRef.current;
    const previous = target.lastProject;
    const update: CaptureUpdate = {
      transport,
      hint,
      project: previous
        ? diffCaptureProject(project, previous, !!target.canPatchNodes)
        : { snapshot: project },
    };
    target.window.postMessage(
      { type: "obs-board-state", session: target.session, update },
      "*",
    );
    target.lastProject = project;
  };
  useEffect(send, [display, draftState === "loading"]);
  useEffect(() => {
    const onCaptureMessage = (event: MessageEvent) => {
      let target = capture.current;
      const { type, session, direction, canPatchNodes } = event.data ?? {};
      if (
        !target &&
        (type === "obs-board-ready" || type === "obs-board-heartbeat") &&
        session &&
        session === rememberedCapture() &&
        event.source &&
        "closed" in event.source
      ) {
        target = {
          window: event.source as Window,
          session,
          ready: false,
          missedHeartbeats: 0,
        };
        capture.current = target;
      }
      if (
        !target ||
        event.source !== target.window ||
        session !== target.session
      )
        return;
      if (type === "obs-board-ready" || type === "obs-board-heartbeat") {
        target.missedHeartbeats = 0;
        target.canPatchNodes = canPatchNodes === true;
        if (!restoring.current)
          target.window.postMessage({ type: "obs-board-alive", session }, "*");
        if (type === "obs-board-ready" || !target.ready) {
          target.ready = true;
          delete target.lastProject;
          setConnected(true);
          setReconnecting(false);
          send();
        }
      } else if (
        target.ready &&
        type === "obs-board-step" &&
        (direction === -1 || direction === 1)
      ) {
        captureStep.current?.(direction);
      }
    };
    const timer = setInterval(() => {
      const target = capture.current;
      if (!target) return;
      if (target.window.closed) {
        capture.current = null;
        rememberCapture(null);
        setConnected(false);
        setReconnecting(false);
      } else if (++target.missedHeartbeats >= missedHeartbeatLimit) {
        target.ready = false;
        setConnected(false);
        setReconnecting(true);
      }
    }, heartbeatMs);
    window.addEventListener("message", onCaptureMessage);
    return () => {
      clearInterval(timer);
      window.removeEventListener("message", onCaptureMessage);
    };
  }, []);
  function openCapture() {
    const current = capture.current;
    if (current?.ready && !current.window.closed) {
      current.window.focus();
      send();
      return;
    }
    const token = current?.session ?? rememberedCapture() ?? newId();
    const url = new URL(location.href);
    url.hash = new URLSearchParams({ capture: token }).toString();
    const opened = window.open(
      url.href,
      "obs-board-" + token,
      "popup,width=752,height=752",
    );
    if (!opened) {
      setBoardOnly(true);
      setStatus(
        "Popup blocked. Capture this tab in board-only mode and press Esc to return.",
      );
      return;
    }
    rememberCapture(token);
    capture.current = {
      window: opened,
      session: token,
      ready: false,
      missedHeartbeats: 0,
    };
    setReconnecting(true);
    setStatus(
      "Capture window opened. Select OBS Chess Board — Capture in OBS Window Capture.",
    );
  }

  function set(next: Project, unsaved = dirty) {
    projectRef.current = next;
    setProject(next);
    void saveDraft({ project: next, dirty: unsaved }, setDraftState);
  }
  function edit(change: (draft: Project) => void) {
    try {
      const previous = projectRef.current;
      const { nodes, assets, ...details } = previous;
      // Assets are immutable. Only editNode clones an existing move before changing it.
      const draft = {
        ...structuredClone(details),
        nodes: [...nodes],
        assets: [...assets],
      };
      change(draft);
      const { nodes: nextNodes, assets: nextAssets, ...nextDetails } = draft;
      // Preserve unchanged object identities for draft storage and capture deltas.
      const keys = Object.keys(nextDetails) as Array<keyof typeof details>;
      let sameDetails = keys.length === Object.keys(details).length;
      for (const key of keys) {
        const previousValue = details[key];
        const value = nextDetails[key];
        const unchanged =
          value === previousValue ||
          (typeof value === "object" &&
            typeof previousValue === "object" &&
            JSON.stringify(value) === JSON.stringify(previousValue));
        if (unchanged && value !== previousValue)
          Object.assign(draft, { [key]: previousValue });
        if (!unchanged) sameDetails = false;
      }
      if (
        nextNodes.length === nodes.length &&
        nextNodes.every((node, i) => nodes[i] === node)
      )
        draft.nodes = nodes;
      if (
        nextAssets.length === assets.length &&
        nextAssets.every((asset, i) => assets[i] === asset)
      )
        draft.assets = assets;
      if (draft.nodes === nodes && draft.assets === assets && sameDetails)
        return;
      setPast((items) => [...items.slice(-49), previous]);
      setFuture([]);
      if (
        transport &&
        draft.nodes !== nodes &&
        (draft.line !== previous.line ||
          draft.nodes.some(
            (node, i) =>
              node !== nodes[i] &&
              (!nodes[i] || clipDuration(node) !== clipDuration(nodes[i])),
          ))
      ) {
        const before =
          previous === project ? clips : timeline(pathTo(previous));
        const updated = timeline(pathTo(draft));
        setTransport(
          (current) => current && retimeTransport(current, before, updated),
        );
      }
      set(draft, true);
      setDirty(true);
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    }
  }
  function editNode(
    change: (step: Node, draft: Project) => void,
    target = node.id,
  ) {
    edit((draft) => {
      const index = draft.nodes.findIndex((item) => item.id === target);
      if (index < 0) return;
      const previous = draft.nodes[index];
      const step = structuredClone(previous);
      draft.nodes[index] = step;
      change(step, draft);
      if (JSON.stringify(step) === JSON.stringify(previous))
        draft.nodes[index] = previous;
    });
  }
  function reset(next: Project, name: string, keepAppearance = false) {
    if (
      dirty &&
      !confirm("Open a different project? This project has unsaved edits.")
    )
      return;
    if (keepAppearance) {
      const current = projectRef.current;
      next.style = { ...current.style };
      try {
        carryMoveLooks(current, next);
      } catch (cause) {
        setError((cause as Error).message);
        return;
      }
    }
    piecePackRequest.current++;
    projectOpenRequest.current++;
    set(next, false);
    setAnchorOverlay(null);
    setInspectedOverlay(undefined);
    setRangeOpen(false);
    setPast([]);
    setFuture([]);
    setTab("line");
    setSelected(null);
    setTransport(null);
    setHint(false);
    setPuzzleMode(false);
    setDialog(null);
    setSourceText("");
    setDirty(false);
    setError("");
    setStatus(name);
  }
  function undo(redo = false) {
    const entries = redo ? future : past;
    const next = entries.at(-1);
    if (!next) return;
    if (redo) {
      setPast([...past, project]);
      setFuture(future.slice(0, -1));
    } else {
      setFuture([...future, project]);
      setPast(past.slice(0, -1));
    }
    set(next, true);
    setAnchorOverlay(null);
    setDirty(true);
    setTransport(null);
    setSelected(null);
  }
  const select = useStableAction((id: string) => {
    const current = projectRef.current;
    const currentLine =
      current.line === line.at(-1)?.id && current.nodes === project.nodes
        ? line
        : pathTo(current);
    if (id !== current.selected)
      set({
        ...current,
        selected: id,
        line: currentLine.some((item) => item.id === id)
          ? current.line
          : continuation(current, id),
      });
    setTransport(null);
    setSelected(null);
    setHint(false);
    setAnchorOverlay(null);
  });
  function step(direction: -1 | 1) {
    const current = projectRef.current;
    const currentLine =
      current.line === project.line && current.nodes === project.nodes
        ? line
        : pathTo(current);
    const shown =
      current === project && transport
        ? positionAt(timed(transport))?.id
        : current.selected;
    const position = Math.max(
      0,
      currentLine.findIndex((item) => item.id === shown),
    );
    const next =
      currentLine[
        Math.max(0, Math.min(currentLine.length - 1, position + direction))
      ];
    if (next.id !== shown || transport) select(next.id);
  }
  function play(
    audition?: (typeof clips)[number],
    range?: ReturnType<typeof recordingRange>,
    offset = 0,
  ) {
    if (!total) return;
    setSelected(null);
    setHint(false);
    setTransport({
      from: audition?.start ?? range?.from ?? 0,
      to: audition?.end ?? range?.to ?? total,
      at: (audition?.start ?? range?.from ?? 0) + offset,
      epoch: playbackNow(),
      run: ++run.current,
      clipId: audition?.node.id,
      range: range?.ids,
      rate: range?.rate,
    });
  }
  function seekMove(local: number, target = node.id) {
    if (projectRef.current.selected !== target || target !== node.id) return;
    // Effects can change the clip length and seek to their first frame in one click.
    const latestClip =
      projectRef.current === project
        ? clip
        : timeline(pathTo(projectRef.current)).find(
            (item) => item.node.id === node.id,
          );
    if (!latestClip) return;
    const { start, end } = latestClip;
    setTransport({
      from: start,
      to: end,
      at: Math.max(start, Math.min(end, start + local)),
      epoch: null,
      run: transport?.run ?? ++run.current,
      clipId: latestClip.node.id,
    });
  }
  function toggle() {
    if (!transport || at >= transport.to) {
      play();
      return;
    }
    const now = playbackNow();
    const elapsed = timed(transport, now);
    if (elapsed >= transport.to) return;
    setTransport({
      ...transport,
      at: elapsed,
      epoch: transport.epoch === null ? now : null,
    });
  }

  useEffect(() => {
    const api = {
      getTimeline: () => ({
        unit: "ms",
        duration: total,
        moves: clips.map(({ node, start, end }) => ({
          id: node.id,
          san: node.san,
          start,
          end,
        })),
      }),
      getRecordingRange: () => {
        const range = recordingRange(clips, project.range);
        return range
          ? {
              from: range.from,
              to: range.to,
              duration: range.duration,
              rate: range.rate,
            }
          : null;
      },
      renderAt: (time: number) => {
        if (!Number.isFinite(time))
          throw Error("Expected a finite time in milliseconds.");
        if (!total) return;
        setHint(false);
        setTransport({
          from: 0,
          to: total,
          at: Math.max(0, Math.min(total, time)),
          epoch: null,
          run: run.current,
        });
      },
    };
    Object.assign(window, { obsChessBoard: api });
  }, [clips, total, project.range]);

  function playMove(input: MoveInput) {
    const old = node.id;
    edit((draft) => {
      const result = appendMove(draft, old, input);
      const existingPath = pathTo(draft).some((item) => item.id === result.id);
      if (!existingPath) draft.line = continuation(draft, result.id);
      draft.selected = result.id;
    });
    setPicker(null);
    setSelected(null);
    setHint(false);
    setTransport(null);
  }

  const drawMark = useStableAction(
    (
      from: Square,
      to: Square,
      action: "move" | "mark",
      color: string = markColor,
    ) => {
      if (anchorOverlay) return;
      const kind =
        action === "mark" ? (from === to ? squareStyle : "arrow") : tool;
      if (kind === "move" || (kind === "arrow" && from === to)) return;
      const [start, end] =
        kind === "fill" || kind === "box"
          ? markCorners(from, to)
          : [from, kind === "circle" ? from : to];
      return makeMark(kind, start, end, color, "preview");
    },
  );

  function onBoard(
    from: Square,
    to: Square,
    action: "move" | "mark",
    color?: string,
  ) {
    if (anchorOverlay) {
      if (action !== "move") return;
      const overlay = node.overlays.find((item) => item.id === anchorOverlay);
      if (overlay) {
        editNode((step) => {
          const item = step.overlays.find(
            (entry) => entry.id === anchorOverlay,
          );
          if (item) {
            item.square = to;
            validateMemeHold(step);
          }
        });
        seekMove(
          phaseStart(node, overlay.phase) +
            overlay.offset +
            overlay.duration / 2,
        );
      }
      setAnchorOverlay(null);
      return;
    }
    setTransport(null);
    if (action === "mark" || tool !== "move") {
      const mark = drawMark(from, to, action, color);
      if (!mark)
        return setStatus("Drag from the arrow’s start to its destination.");
      const target = transport ? positionAt(timed(transport)) : node;
      if (target.id !== node.id) select(target.id);
      editNode((step) => {
        const existing = step.marks.findIndex((item) => {
          if (item.phase !== "Position" || item.kind !== mark.kind)
            return false;
          const [start, end] =
            item.kind === "fill" || item.kind === "box"
              ? markCorners(item.from, item.to)
              : [item.from, item.to];
          return start === mark.from && end === mark.to;
        });
        if (existing < 0) {
          if (step.marks.length < 100)
            step.marks.push({ ...mark, id: newId() });
          else
            throw Error(
              "This move already has 100 marks. Remove a mark to add another.",
            );
        } else if (step.marks[existing].color === mark.color) {
          step.marks.splice(existing, 1);
        } else step.marks[existing].color = mark.color;
      }, target.id);
      return;
    }
    if (transport) {
      setStatus(
        "Preview stopped at the selected position. You can play moves on the board now.",
      );
      return;
    }
    const origin = from === to && selected && selected !== to ? selected : from;
    if (origin === to) {
      const piece = moveGame.get(from);
      setSelected(
        piece?.color === moveGame.turn()
          ? selected === from
            ? null
            : from
          : null,
      );
      return;
    }
    const moves = moveGame
      .moves({ square: origin, verbose: true })
      .filter((move) => move.to === to);
    if (!moves.length) {
      setSelected(moveGame.get(to)?.color === moveGame.turn() ? to : null);
      setStatus("Choose a legal move.");
      return;
    }
    if (moves.some((move) => move.promotion)) {
      setPicker({ from: origin, to });
      return;
    }
    playMove({ from: origin, to });
  }

  const handleKeys = useStableAction((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      if (anchorOverlay) setAnchorOverlay(null);
      else if (boardOnly) setBoardOnly(false);
      else setSelected(null);
      return;
    }
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (
      event.defaultPrevented ||
      dialog ||
      picker ||
      anchorOverlay ||
      target?.closest("input,textarea,select,[contenteditable]")
    )
      return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo(event.shiftKey);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    } else if (event.key === " " && !target?.closest("button")) {
      event.preventDefault();
      toggle();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", handleKeys);
    return () => window.removeEventListener("keydown", handleKeys);
  }, [handleKeys]);

  const style = <K extends keyof Style>(key: K, value: Style[K]) =>
    edit((draft) => {
      draft.style[key] = value;
    });
  const flip = () =>
    style(
      "orientation",
      project.style.orientation === "white" ? "black" : "white",
    );
  const fileName =
    project.title.replace(/[^\p{L}\p{N} -]/gu, "").trim() || "Chess Board";
  const updateProject = useStableAction(edit);
  const playSelected = useStableAction(() => play(clip));
  const applyShorts = useStableAction(
    (next: Shorts | undefined, mode: "full" | "move" | "still") => {
      editNode((step) => {
        if (next) step.motion.shorts = next;
        else delete step.motion.shorts;
      });
      if (mode === "still" || !clip) return;
      const updated = projectRef.current.nodes.find(
        (step) => step.id === node.id,
      );
      if (!updated) return;
      // Earlier clips haven't changed. Audition the new clip length immediately.
      const latest = {
        ...clip,
        node: updated,
        end: clip.start + clipDuration(updated),
      };
      play(
        latest,
        undefined,
        mode === "full" ? 0 : phaseStart(updated, "During move"),
      );
    },
  );
  const inspectOverlay = useStableAction((overlayId: string) => {
    setInspectedOverlay(overlayId);
    setTab("layer");
  });
  const updateMove = useStableAction(editNode);
  const previewMove = useStableAction(seekMove);
  const boardAction = useStableAction(onBoard);
  const pickOverlaySquare = useStableAction((id: string) => {
    setAnchorOverlay(id);
    setInspectedOverlay(id);
    setTransport(null);
  });
  const copyMarks = useStableAction(() => {
    clipboard.current = structuredClone(node.marks);
    setStatus("Copied marks from this step.");
  });
  const pasteMarks = useStableAction(() => {
    if (!clipboard.current.length)
      return setStatus("Copy marks from a step first.");
    editNode((step) =>
      step.marks.push(
        ...clipboard.current.slice(0, 100 - step.marks.length).map((mark) => ({
          ...mark,
          id: newId(),
          phase: step.move ? mark.phase : "Position",
        })),
      ),
    );
  });
  const chooseRange = useStableAction((range: NonNullable<Project["range"]>) =>
    edit((draft) => {
      draft.range = range;
    }),
  );
  const replayRange = useStableAction(
    (range: NonNullable<ReturnType<typeof recordingRange>>) =>
      play(undefined, range),
  );
  const saveCue = useStableAction((cue: string) =>
    editNode((step) => {
      step.cue = cue;
    }),
  );
  const exportCues = useStableAction((content: string) =>
    download(fileName + "-OBS-cues.txt", content, "text/plain"),
  );
  const updateCaption = useStableAction(
    (captions: NonNullable<Node["captions"]>) =>
      updateMove((step) => {
        step.captions = captions;
      }),
  );
  const captionLayout = useStableAction(
    (layout: NonNullable<Style["captionLayout"]>) =>
      style("captionLayout", layout),
  );
  const savedRange = useMemo(
    () =>
      project.range &&
      clips.some((clip) => clip.node.id === project.range?.start) &&
      clips.some((clip) => clip.node.id === project.range?.end)
        ? recordingRange(clips, project.range)
        : undefined,
    [clips, project.range],
  );
  const saveLook = useStableAction((name: string) => {
    let id: string | undefined;
    edit((draft) => {
      id = saveMoveLook(draft, node, name);
    });
    if (id) setStatus(`Saved move look “${name.trim()}”.`);
    return id;
  });
  const applyLook = useStableAction((id: string, toRange: boolean) => {
    const ids = new Set(
      toRange
        ? (savedRange?.clips.map((clip) => clip.node.id) ?? [])
        : [node.id],
    );
    if (!ids.size) return;
    let applied = false;
    edit((draft) => {
      const look = draft.looks?.find((item) => item.id === id);
      if (!look) return;
      const unused: string[] = [];
      draft.nodes = draft.nodes.map((step) => {
        if (!ids.has(step.id)) return step;
        unused.push(...step.overlays.map((overlay) => overlay.asset));
        return applyMoveLook(step, look);
      });
      pruneLookMedia(draft, unused);
      applied = true;
    });
    if (applied)
      setStatus(
        ids.size === 1
          ? "Applied move look."
          : `Applied move look to ${ids.size} moves.`,
      );
  });
  const deleteLook = useStableAction((id: string) =>
    edit((draft) => {
      const look = draft.looks?.find((item) => item.id === id);
      if (!look) return;
      draft.looks = draft.looks?.filter((item) => item.id !== id);
      pruneLookMedia(
        draft,
        look.overlays.map((overlay) => overlay.asset),
      );
    }),
  );
  const anchorMode = node.overlays.find(
    (overlay) => overlay.id === anchorOverlay,
  )?.square;
  const pickAnchor =
    anchorMode === "start"
      ? node.move?.from
      : anchorMode === "end"
        ? node.move?.to
        : anchorMode === "board"
          ? undefined
          : anchorMode;
  function positionAt(time: number) {
    const shown = transport && activeClip(clips, transport, time);
    if (!shown) return node;
    return time - shown.start < phaseStart(shown.node, "On landing")
      ? shown.parent
      : shown.node;
  }
  const visibleNode = positionAt(at);
  const copyFen = async () => {
    const fen = positionAt(transport ? timed(transport) : 0).fen;
    try {
      await navigator.clipboard.writeText(fen);
      setStatus("Copied the visible position as FEN.");
    } catch {
      setFenToCopy(fen);
      setDialog("copy-fen");
    }
  };
  const onWheelStep = useStableAction(step);
  const wheelStep =
    line.length > 1 && !dialog && !picker && !anchorOverlay
      ? onWheelStep
      : undefined;
  captureStep.current = wheelStep;
  const displayIndex =
    transport && visibleNode ? line.indexOf(visibleNode) : index;
  const availablePieceSets = pieceSets.filter(
    (set) =>
      set !== "Custom" ||
      Object.keys(project.customPieces).length > 0 ||
      project.style.pieceSet === "Custom" ||
      project.style.blackPieceSet === "Custom",
  );
  const shortsPanel =
    transport &&
    !transport.clipId &&
    visibleNode.move &&
    visibleNode.id !== node.id ? (
      <button className="shorts-open" onClick={() => select(visibleNode.id)}>
        ✦ Edit Shorts effects on {visibleNode.san}
      </button>
    ) : (
      node.move && (
        <ShortsPanel
          node={node}
          layout={project.style.captionLayout}
          changeLayout={captionLayout}
          apply={applyShorts}
          replay={playSelected}
          seek={previewMove}
        />
      )
    );
  if (boardOnly)
    return (
      <main className="capture-stage board-only">
        <LiveBoard display={display} clips={clips} onWheelStep={wheelStep} />
        <button className="leave-board" onClick={() => setBoardOnly(false)}>
          Back to editor · Esc
        </button>
      </main>
    );
  return (
    <div
      className="app"
      data-editor-tab={tab}
      style={{ "--preview-size": previewSize + "dvh" } as React.CSSProperties}
    >
      <header className="topbar">
        <div className="identity">
          <span aria-hidden="true" className="logo">
            ♞
          </span>
          <div>
            <h1>OBS Chess Board</h1>
            <small>Local tactics and short-form lessons</small>
          </div>
        </div>
        <div className="button-row">
          <button
            onClick={() => {
              setDialog("import");
              setError("");
            }}
          >
            Paste FEN or PGN
          </button>
          <button onClick={() => projectFile.current?.click()}>
            Open project
          </button>
          <button
            onClick={() => {
              download(
                fileName + ".obsboard.json",
                JSON.stringify(project),
                "application/json",
              );
              setDirty(false);
              void saveDraft({ project, dirty: false }, setDraftState);
              setStatus("Project saved with its local media.");
            }}
          >
            Save project
          </button>
          <button className="primary" onClick={openCapture}>
            {connected
              ? "Focus capture view"
              : reconnecting
                ? "Reconnect capture"
                : "Open capture view"}
          </button>
        </div>
        <input
          ref={projectFile}
          hidden
          type="file"
          accept=".json,application/json"
          aria-label="Open board project file"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const request = ++projectOpenRequest.current;
            try {
              if (file.size > 24_000_000)
                throw Error("Choose a project file under 24 MB.");
              const contents = await file.text();
              if (request === projectOpenRequest.current)
                reset(openProject(contents), "Project opened.");
            } catch (cause) {
              if (request === projectOpenRequest.current)
                setError((cause as Error).message);
            }
          }}
        />
      </header>
      <main className="workspace" data-panel-side={panelSide}>
        <div className="stage-column">
          <div className="stage-heading">
            <div>
              <span className="eyebrow">
                {connected
                  ? "● Capture connected"
                  : reconnecting
                    ? "Capture disconnected"
                    : "Board editor"}
              </span>
              <h2>{project.title}</h2>
            </div>
            <div className="button-row">
              <button onClick={() => setDialog("appearance")}>
                Appearance
              </button>
              <button onClick={flip}>Flip board</button>
              <button onClick={() => setBoardOnly(true)}>Board only</button>
              {tab === "layer" && (
                <label className="preview-size">
                  Preview size
                  <input
                    type="range"
                    min={24}
                    max={64}
                    value={previewSize}
                    onChange={(event) =>
                      setPreviewSize(event.target.valueAsNumber)
                    }
                  />
                </label>
              )}
            </div>
          </div>
          {anchorOverlay && (
            <div className="pick-anchor" role="status">
              Click a square to place the meme · Esc to cancel
            </div>
          )}
          <div className="board-wrap">
            <LiveBoard
              display={display}
              clips={clips}
              interactive
              pickSquare={!!anchorOverlay}
              pickAnchor={pickAnchor}
              showBounds={tab === "layer"}
              selected={selected}
              legal={legal}
              onBoard={boardAction}
              drawMark={drawMark}
              onWheelStep={wheelStep}
            />
          </div>
          <div className="transport">
            <div className="button-row">
              <button
                aria-label="First position"
                onClick={() => select(line[0].id)}
                disabled={index === 0 && !transport}
              >
                ⏮
              </button>
              <button
                aria-label="Previous position"
                onClick={() => step(-1)}
                title="Previous position · Scroll up"
                disabled={displayIndex <= 0}
              >
                ‹
              </button>
              <button className="primary" onClick={toggle} disabled={!total}>
                {playing
                  ? "Pause"
                  : transport && at < transport.to
                    ? "Resume playback"
                    : "Play sequence"}
              </button>
              <button
                aria-label="Next position"
                onClick={() => step(1)}
                title="Next position · Scroll down"
                disabled={displayIndex >= line.length - 1}
              >
                ›
              </button>
              <button
                aria-label="Last position"
                onClick={() => select(line.at(-1)!.id)}
                disabled={index === line.length - 1 && !transport}
              >
                ⏭
              </button>
              {transport && (
                <button onClick={() => setTransport(null)}>Stop</button>
              )}
            </div>
            <span className="clock">
              {transport?.range ? (
                <>
                  {seconds((at - transport.from) / (transport.rate ?? 1))} /{" "}
                  {seconds(
                    (transport.to - transport.from) / (transport.rate ?? 1),
                  )}
                </>
              ) : (
                <>
                  {seconds(transport ? at : (clip?.end ?? 0))} /{" "}
                  {seconds(total)}
                </>
              )}
            </span>
          </div>
          <MarkToolbar
            tool={tool}
            setTool={setTool}
            color={markColor}
            setColor={setMarkColor}
            squareStyle={squareStyle}
            setSquareStyle={setSquareStyle}
          />
          {clip ? (
            <MoveTimeline
              key={node.id}
              node={node}
              assets={project.assets}
              localTime={
                transport
                  ? Math.max(
                      0,
                      Math.min(clip.end - clip.start, at - clip.start),
                    )
                  : clip.end - clip.start
              }
              seek={previewMove}
              play={playSelected}
              editNode={updateMove}
              inspect={inspectOverlay}
            />
          ) : (
            <div className="card start-tools button-row">
              <button
                onClick={() => {
                  setDialog("position");
                  setError("");
                }}
              >
                Position editor
              </button>
              <button
                onClick={() =>
                  reset(
                    newProject(DEFAULT_POSITION),
                    "Standard starting position.",
                    true,
                  )
                }
              >
                New standard game
              </button>
              <button
                onClick={() =>
                  reset(example(), "Loaded the knight fork example.", true)
                }
              >
                Load example
              </button>
              <button
                className="shorts-open"
                onClick={() =>
                  reset(
                    timedPuzzle(),
                    "Press Play sequence to watch the timed fork. Choose Nf6+ to edit the reveal.",
                  )
                }
              >
                Load timed puzzle
              </button>
            </div>
          )}
          <p className="notice" role="status">
            {status}
          </p>
          <small
            className="draft-badge"
            data-draft-state={draftState}
            aria-label="Draft recovery status"
          >
            {draftState === "saved"
              ? "Draft saved locally"
              : draftState === "saving"
                ? "Saving draft…"
                : draftState === "conflict"
                  ? "Another tab saved newer edits. Save this project as a file to keep this tab’s changes."
                  : draftState === "unavailable"
                    ? "Draft storage unavailable. Save project to keep a copy."
                    : ""}
          </small>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <aside className="sidebar" aria-label="Board tools and move list">
          <div className="panel-position">
            <span>Move panel</span>
            <div
              className="segmented"
              role="group"
              aria-label="Move panel side"
            >
              <button
                aria-label="Move panel left"
                aria-pressed={panelSide === "left"}
                onClick={() => setPanelSide("left")}
              >
                Left
              </button>
              <button
                aria-label="Move panel right"
                aria-pressed={panelSide === "right"}
                onClick={() => setPanelSide("right")}
              >
                Right
              </button>
            </div>
          </div>
          <section className="card overview">
            <label>
              Project title
              <input
                value={project.title}
                maxLength={100}
                onChange={(e) => {
                  const title = e.target.value;
                  if (title)
                    edit((draft) => {
                      draft.title = title;
                    });
                }}
              />
            </label>
            <div className="button-row">
              <button disabled={!past.length} onClick={() => undo()}>
                Undo
              </button>
              <button disabled={!future.length} onClick={() => undo(true)}>
                Redo
              </button>
              <button onClick={() => void copyFen()}>Copy FEN</button>
              <button
                disabled={line.length < 2}
                onClick={() =>
                  download(
                    fileName + ".pgn",
                    exportPgn(project),
                    "application/x-chess-pgn",
                  )
                }
              >
                Export PGN
              </button>
            </div>
          </section>
          <div className="tab-row" role="group" aria-label="Editor panel">
            <button
              aria-pressed={tab === "line"}
              onClick={() => setTab("line")}
            >
              Moves & puzzle
            </button>
            <button
              aria-pressed={tab === "layer"}
              onClick={() => setTab("layer")}
            >
              Marks & effects
            </button>
          </div>
          {tab === "line" ? (
            <>
              <section className="card">
                <div className="move-heading">
                  <h2>Moves</h2>
                  {line.length > 1 && (
                    <span className="small muted">
                      {Math.max(0, displayIndex)} / {line.length - 1}
                    </span>
                  )}
                </div>
                <p className="small muted">
                  {line.length > 1
                    ? "Click a move or scroll over the board to step through the game."
                    : "Play a move on the board or paste a PGN."}
                </p>
                <MoveList
                  line={line}
                  active={transport?.clipId ? node : visibleNode}
                  onSelect={select}
                />
                {shortsPanel ||
                  (line[1] && (
                    <button
                      className="shorts-open"
                      onClick={() => select(line[1].id)}
                    >
                      ✦ Try Shorts effects on {line[1].san}
                    </button>
                  ))}
                <button
                  disabled={!clips.length}
                  aria-expanded={rangeOpen}
                  onClick={() => setRangeOpen(!rangeOpen)}
                >
                  Record range
                </button>
                {rangeOpen && (
                  <RecordRange
                    clips={clips}
                    project={project}
                    selected={node}
                    setRange={chooseRange}
                    playRange={replayRange}
                    setCue={saveCue}
                    exportCues={exportCues}
                  />
                )}
                <div className="variation-list">
                  {project.nodes.filter((item) => item.parent === node.id)
                    .length > 1 && (
                    <>
                      <h3>Variations from this position</h3>
                      <div className="button-row">
                        {project.nodes
                          .filter((item) => item.parent === node.id)
                          .map((child) => (
                            <button
                              key={child.id}
                              aria-pressed={line.includes(child)}
                              onClick={() => select(child.id)}
                            >
                              {child.san}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                  {node.parent &&
                    project.nodes.filter((item) => item.parent === node.parent)
                      .length > 1 && (
                      <>
                        <h3>Alternative moves</h3>
                        <div className="button-row">
                          {project.nodes
                            .filter((item) => item.parent === node.parent)
                            .map((child) => (
                              <button
                                key={child.id}
                                aria-pressed={node.id === child.id}
                                onClick={() => select(child.id)}
                              >
                                {child.san}
                              </button>
                            ))}
                        </div>
                      </>
                    )}
                </div>
                <button onClick={() => setTab("layer")}>
                  Edit marks & effects for this step
                </button>
              </section>
              <section className="card">
                <h2>Puzzle cues</h2>
                <div className="button-row">
                  <button
                    aria-pressed={puzzleMode}
                    onClick={() => {
                      setPuzzleMode(!puzzleMode);
                      if (!puzzleMode) {
                        select(project.root);
                        setStatus(
                          "Puzzle ready. Give your viewer time to guess.",
                        );
                      }
                    }}
                  >
                    Show puzzle
                  </button>
                  <button
                    aria-pressed={hint}
                    disabled={!total}
                    onClick={() => {
                      select(project.root);
                      setHint(!hint);
                    }}
                  >
                    Reveal hint
                  </button>
                  <button
                    disabled={!total}
                    onClick={() => {
                      setPuzzleMode(false);
                      play();
                    }}
                  >
                    Reveal solution
                  </button>
                </div>
              </section>
            </>
          ) : (
            <>
              {shortsPanel}
              <Inspector
                project={project}
                node={node}
                edit={updateProject}
                editNode={updateMove}
                seek={previewMove}
                report={setError}
                inspectedOverlay={inspectedOverlay}
                pickSquare={pickOverlaySquare}
                changeCaption={updateCaption}
                changeCaptionLayout={captionLayout}
                rangeLookCount={savedRange?.clips.length ?? 0}
                saveLook={saveLook}
                applyLook={applyLook}
                deleteLook={deleteLook}
                copyMarks={copyMarks}
                pasteMarks={pasteMarks}
              />
            </>
          )}
        </aside>
      </main>
      {dialog === "copy-fen" && (
        <Dialog
          title="Copy position FEN"
          close={() => setDialog(null)}
          onOpen={(dialog) => {
            const field = dialog.querySelector("textarea");
            field?.focus();
            field?.select();
          }}
        >
          <p>Copy the selected text with Ctrl+C or ⌘C.</p>
          <label>
            Position FEN
            <textarea value={fenToCopy} readOnly rows={3} />
          </label>
        </Dialog>
      )}
      {dialog === "import" && (
        <Dialog title="Paste FEN or PGN" close={() => setDialog(null)}>
          <label>
            Position or game text
            <textarea
              autoFocus
              rows={7}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="button-row">
            <button
              className="primary"
              disabled={!sourceText.trim()}
              onClick={() => {
                try {
                  const value = sourceText.trim();
                  if (value.length > 500_000)
                    throw Error("Paste a game under 500 KB.");
                  const next = /^[prnbqk1-8]+(?:\/[prnbqk1-8]+){7}\s/i.test(
                    value,
                  )
                    ? newProject(value, "Custom position")
                    : newFromPgn(value);
                  reset(
                    next,
                    "Position loaded. Select a piece or choose a move in the list.",
                    true,
                  );
                } catch (cause) {
                  setError((cause as Error).message);
                }
              }}
            >
              Load position or game
            </button>
            <button
              onClick={() => {
                setError("");
                setDialog("position");
              }}
            >
              Open position editor
            </button>
          </div>
        </Dialog>
      )}
      {dialog === "position" && (
        <PositionEditor
          fen={node.fen}
          close={() => setDialog(null)}
          apply={(fen) =>
            reset(
              newProject(fen, "Custom position"),
              "Custom position loaded.",
              true,
            )
          }
        />
      )}
      {dialog === "appearance" && (
        <Dialog title="Board appearance" close={() => setDialog(null)}>
          <ThemePicker project={project} edit={updateProject} />
          <div className="fields">
            <label>
              Light squares
              <input
                type="color"
                value={project.style.light}
                onChange={(e) => style("light", e.target.value)}
              />
            </label>
            <label>
              Dark squares
              <input
                type="color"
                value={project.style.dark}
                onChange={(e) => style("dark", e.target.value)}
              />
            </label>
            <label>
              Orientation
              <select
                value={project.style.orientation}
                onChange={(e) =>
                  style("orientation", e.target.value as Style["orientation"])
                }
              >
                <option value="white">White at bottom</option>
                <option value="black">Black at bottom</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={project.style.coordinates}
                onChange={(e) => style("coordinates", e.target.checked)}
              />{" "}
              Coordinates
            </label>
          </div>
          <section className="piece-options" aria-label="Piece artwork">
            <div
              className="piece-samples"
              aria-hidden="true"
              style={{
                background: `linear-gradient(135deg, ${project.style.light} 50%, ${project.style.dark} 50%)`,
              }}
            >
              <PieceVisual
                set={pieceSetFor(project.style, "w")}
                piece="wN"
                edge={project.style.pieceEdge}
                source={pieceImage(
                  project,
                  "wN",
                  pieceSetFor(project.style, "w"),
                )}
              />
              <PieceVisual
                set={pieceSetFor(project.style, "b")}
                piece="bQ"
                edge={project.style.pieceEdge}
                source={pieceImage(
                  project,
                  "bQ",
                  pieceSetFor(project.style, "b"),
                )}
              />
            </div>
            <div className="fields">
              <div className="piece-option">
                <label htmlFor="piece-set">Piece set</label>
                <select
                  id="piece-set"
                  value={project.style.pieceSet}
                  onChange={(event) =>
                    style("pieceSet", event.target.value as Style["pieceSet"])
                  }
                >
                  {availablePieceSets.map((set) => (
                    <option key={set} value={set}>
                      {pieceSetLabel(set)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="piece-option">
                <label htmlFor="black-piece-set">Black piece set</label>
                <select
                  id="black-piece-set"
                  value={project.style.blackPieceSet ?? ""}
                  onChange={(event) =>
                    style(
                      "blackPieceSet",
                      (event.target.value ||
                        undefined) as Style["blackPieceSet"],
                    )
                  }
                >
                  <option value="">Match White</option>
                  {availablePieceSets.map((set) => (
                    <option key={set} value={set}>
                      {pieceSetLabel(set)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
          <PieceArtPicker
            project={project}
            sets={availablePieceSets}
            applySet={(set, side) =>
              edit((draft) => {
                if (side === "Black") draft.style.blackPieceSet = set;
                else {
                  draft.style.pieceSet = set;
                  if (side === "Both") delete draft.style.blackPieceSet;
                }
              })
            }
            changeEdge={(value) => style("pieceEdge", value)}
          />
          <label className="file-control">
            Import local piece pack
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              onChange={async (event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (!files.length) return;
                const sourceRoot = projectRef.current.root;
                const request = ++piecePackRequest.current;
                const isCurrent = () =>
                  request === piecePackRequest.current &&
                  projectRef.current.root === sourceRoot;
                try {
                  if (files.length !== 12)
                    throw Error(
                      "Choose one image for each of the twelve piece and color combinations.",
                    );
                  const named = files.map((file) => {
                    const match =
                      /^([wb])([kqrbnp])\.(?:png|jpe?g|webp|gif)$/i.exec(
                        file.name,
                      );
                    if (!match)
                      throw Error(
                        "Name each piece by color and type, such as wN.png or bK.png.",
                      );
                    return [
                      match[1].toLowerCase() + match[2].toUpperCase(),
                      file,
                    ] as const;
                  });
                  if (new Set(named.map(([key]) => key)).size !== 12)
                    throw Error(
                      "Choose one image for each of the twelve piece and color combinations.",
                    );
                  const entries = await Promise.all(
                    named.map(
                      async ([key, file]) =>
                        [key, await readAsset(file)] as const,
                    ),
                  );
                  if (!isCurrent()) return;
                  edit((draft) => {
                    const old = new Set(Object.values(draft.customPieces));
                    const used = new Set(
                      draft.nodes.flatMap((step) =>
                        step.overlays.map((item) => item.asset),
                      ),
                    );
                    const keep = draft.assets.filter(
                      (asset) =>
                        !old.has(asset.id) ||
                        used.has(asset.id) ||
                        lookUsesAsset(draft, asset.id),
                    );
                    if (
                      keep.length + entries.length > 30 ||
                      keep
                        .concat(entries.map(([, asset]) => asset))
                        .reduce((size, asset) => size + asset.data.length, 0) >
                        20_000_000
                    )
                      throw Error(
                        "The piece pack would exceed this project’s media limit.",
                      );
                    draft.customPieces = Object.fromEntries(
                      entries.map(([key, asset]) => [key, asset.id]),
                    );
                    draft.assets = [
                      ...keep,
                      ...entries.map(([, asset]) => asset),
                    ];
                    draft.style.pieceSet = "Custom";
                  });
                } catch (cause) {
                  if (isCurrent()) setError((cause as Error).message);
                }
              }}
            />
          </label>
          <button
            onClick={() =>
              edit((draft) => {
                draft.style = {
                  ...defaultStyle,
                  captionLayout: draft.style.captionLayout,
                };
              })
            }
          >
            Reset appearance
          </button>
          <p className="muted small">
            Choose twelve local images you have permission to use. Name them wK,
            wQ, wR, wB, wN, wP and the six corresponding b-prefixed files.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </Dialog>
      )}
      {picker && (
        <Dialog title="Choose promotion piece" close={() => setPicker(null)}>
          <div className="button-row">
            {(
              [
                ["q", "Queen"],
                ["r", "Rook"],
                ["b", "Bishop"],
                ["n", "Knight"],
              ] as const
            ).map(([promotion, label]) => (
              <button
                key={promotion}
                onClick={() => playMove({ ...picker, promotion })}
              >
                {label}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
