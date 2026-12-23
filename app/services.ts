// What this Mac offers (ThreeRT.local in the ThreeRT client; ThreeRT's docs/LOCAL-SERVICES.md). Without it, in a
// browser or on another client, Orgel only shows its examples.
export interface MacFile { id: string; name: string; bytes: number; kind: "audio" | "text" | "image" | "other"; title?: string; artist?: string; album?: string; duration?: number; protected?: boolean }
export interface MacSong extends MacFile { lyrics?: string; artwork: boolean; bpm?: number }
export interface Playing { app: "spotify" | "music"; playing: boolean; title: string; artist: string; album: string; duration: number; position?: number; at: number }
export type Said = { type: "text"; text: string } | { type: "image"; mime: string; data: string };
export interface Limits { [window: string]: { used: number; resetsAt?: number | null } }
export type AgentId = "claude" | "codex" | "agy";
/** A coding agent, whether it is here or not; `get`: where to get it, `signIn`: what to type to sign in */
export interface Agent { id: AgentId; name: string; installed: boolean; signedIn: boolean; version?: string; problem?: string; get: string; signIn: string }
export interface Mac {
  services: string[];
  agent?: {
    status(): Promise<Agent[]>;
    open(o: { with: AgentId; system?: string; model?: string; effort?: string }): Promise<{ say(parts: string | Said[], onText?: (soFar: string) => void): Promise<{ text: string; tokens: number; limits: Limits | null }>; close(): void }>;
  };
  music?: {
    pick(): Promise<MacFile[]>; library(): Promise<MacFile[]>; info(id: string): Promise<MacSong>;
    read(id: string): Promise<ArrayBuffer>; artwork(id: string): Promise<ArrayBuffer | null>;
    onDrop(f: (files: MacFile[]) => void): () => void; onDrag(f: (over: boolean) => void): () => void;
  };
  now?: { watch(f: (p: Playing | null) => void): () => void; get(): Promise<Playing | null>; toggle(): Promise<void>; seek(s: number): Promise<void>; next(): Promise<void>; previous(): Promise<void> };
  files?: {
    read(path: string): Promise<string | null>; readBytes(path: string): Promise<ArrayBuffer | null>; write(path: string, data: string | ArrayBuffer | Uint8Array): Promise<void>;
    list(path?: string): Promise<{ name: string; folder: boolean; bytes: number; changed: number }[]>; remove(path: string): Promise<void>; reveal(path?: string): Promise<void>;
  };
  fetch?(url: string): Promise<{ status: number; type: string; body: ArrayBuffer }>;
}
/** Whether there is a Mac to ask, before asking. */
export const offered = (): boolean => !!(globalThis as any).ThreeRT?.local;
export const openMac = (): Promise<Mac> => (globalThis as any).ThreeRT.local.open();
export const inClient = (): boolean => /ThreeRT\//.test(navigator.userAgent);
