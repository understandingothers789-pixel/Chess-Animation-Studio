import type { Project, Asset, Format, PlaybackMode } from "./core/project";
export interface Settings {
  ffmpeg: string;
  stockfish: string;
  encoder: "auto" | "software";
  tokenPresent: boolean;
  whisper?: string;
  whisperModel?: string;
  platform?: string;
  architecture?: string;
}
export interface ExportOptions {
  mode?: PlaybackMode;
  format: Format;
  start: number;
  end: number;
  width?: number;
  height?: number;
  fps?: number;
}
export interface ExportProgress {
  phase: string;
  done: number;
  total: number;
  path?: string;
  error?: string;
  etaSeconds?: number;
}
export interface RecoverySummary {
  id: string;
  projectId: string;
  title: string;
  path: string | null;
  updated: number;
}
export interface Studio {
  chooseTranscript(): Promise<{ text: string; name: string } | null>;
  whisperTool(kind: "binary" | "model"): Promise<Settings>;
  whisperSetup(): Promise<void>;
  whisperInstall(): Promise<Settings>;
  transcribe(
    asset: Asset,
    mode: PlaybackMode,
  ): Promise<import("./core/transcriptModel").Transcript>;
  cancelTranscription(): Promise<void>;
  sample(): Promise<Project>;
  open(): Promise<{ project: Project; path: string } | null>;
  openPath(path: string): Promise<{ project: Project; path: string }>;
  save(p: Project, as: boolean): Promise<string | null>;
  projectReport(p: Project): Promise<string | null>;
  recover(): Promise<{ project: Project; path: string | null } | null>;
  listRecovery(includeSaved?: boolean): Promise<RecoverySummary[]>;
  openRecovery(id: string): Promise<{ project: Project; path: string | null }>;
  discardRecovery(id?: string): Promise<void>;
  autosave(p: Project, preserveCheckpoint?: string): Promise<void>;
  onFlushRecovery(cb: () => void): () => void;
  recoveryFlushed(): void;
  recent(): Promise<string[]>;
  importAsset(
    kind: Asset["kind"],
    trim?: Asset["videoTrim"],
  ): Promise<Asset | null>;
  retimeIntro(
    asset: Asset,
    trim: NonNullable<Asset["videoTrim"]>,
  ): Promise<Asset>;
  introSourceFrame(asset: Asset, time: number): Promise<string | null>;
  assetData(a: Asset): Promise<string | null>;
  assetStatus(assets: Asset[]): Promise<Record<string, string | null>>;
  collect(p: Project): Promise<{ project: Project; path: string } | null>;
  badgePack(): Promise<{
    assets: Asset[];
    mapping: Record<string, string>;
  } | null>;
  chooseText(kind: "pgn" | "fen"): Promise<string | null>;
  settings(): Promise<Settings>;
  tool(kind: "ffmpeg" | "stockfish"): Promise<Settings>;
  stockfishInstall(): Promise<Settings | null>;
  cancelStockfishInstall(): Promise<void>;
  showStockfish(): Promise<void>;
  onStockfishProgress(cb: (message: string) => void): () => void;
  setEncoder(encoder: "auto" | "software"): Promise<void>;
  token(value: string): Promise<void>;
  logs(): Promise<void>;
  analyze(
    p: Project,
    kind: "book" | "engine" | "starter",
    indices: number[],
  ): Promise<Record<string, Project["moves"][number]["analysis"]>>;
  cancelAnalysis(): Promise<void>;
  onAnalysis(cb: (v: { done: number; total: number }) => void): () => void;
  export(p: Project, options: ExportOptions): Promise<boolean>;
  cancelExport(): Promise<void>;
  showExport(): Promise<void>;
  onExport(cb: (p: ExportProgress) => void): () => void;
  onTask(
    cb: (v: {
      project: Project;
      options: ExportOptions;
      assets: Record<string, string>;
    }) => void,
  ): () => void;
  frame(buffer: Uint8Array, index: number): Promise<void>;
  finish(error?: string): Promise<void>;
  workerReady(): void;
  presentation(portrait?: boolean): Promise<void>;
  present(state: {
    project: Project;
    time: number;
    playing: boolean;
    mode?: PlaybackMode;
    assets: Record<string, string>;
  }): void;
  onPresentation(
    cb: (s: {
      project: Project;
      time: number;
      playing: boolean;
      mode?: PlaybackMode;
      assets: Record<string, string>;
      at: number;
    }) => void,
  ): () => void;
}
declare global {
  interface Window {
    studio: Studio;
  }
}
