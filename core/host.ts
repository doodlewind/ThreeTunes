// What the program around the core does for it: files, sound, the web, agents, the stage. In the app that is Swift
// (macos/App/Host.swift); in tests it is test/host.ts. The core is the app's own code and has no page: no DOM, no
// timers but these, no three.js.
//
// A path is in the app's own folder ("songs.json"), in the app itself ("app:themes/yoru/theme.js"), or anywhere
// on this computer ("/Users/…"), for the listener's songs and for folders of themes they chose.
import type { Line, Section } from "../stage/song.ts";
import type { Part } from "../songs/file.ts";

export interface Entry { name: string; folder: boolean; bytes: number; changed: number }
/** A sound file. `ranges`: what `hash` takes, when the file does not name its sound itself. */
export interface FileFacts { path: string; title?: string; artist?: string; album?: string; isrc?: string; bpm?: number; lyrics?: string; duration: number; /** sold with a lock on it */ locked?: boolean; audio?: string; ranges?: Part[]; cover?: Part & { mime: string } }
/** What was heard in a recording. The table for the stage and the fingerprint are files (`<out>.table`, `<out>.print`). */
export interface Study { bpm: number; sections: Section[]; /** loudness, 60 figures from 0 to 1 */ energy: number[] }
export type Said = { type: "text"; text: string } | { type: "image"; mime: string; data: string };
export interface Look { kind: "search" | "page"; what: string }
export interface Limits { [window: string]: { used: number; resetsAt?: number | null } }
export type AgentId = "claude" | "codex" | "agy";
/** `get`: where to get it; `signIn`: what to type to sign in */
export interface Agent { id: AgentId; name: string; installed: boolean; signedIn: boolean; version?: string; problem?: string; get: string; signIn: string }

export interface Host {
  /** the listener's home folder */
  home: string;
  now(): number;
  after(seconds: number, f: () => void): () => void;
  /** To the windows: one part of how things are (core/app.ts State). */
  tell(part: string, value: unknown): void;
  /** To the stage (page/main.ts). */
  stage(message: object): void;
  /** An address the stage can fetch this file at. */
  url(path: string): string;
  files: {
    read(path: string): Promise<string | null>;
    write(path: string, text: string): Promise<void>;
    writeBytes(path: string, base64: string): Promise<void>;
    copy(from: string, to: string): Promise<void>;
    /** To the Trash when `trash`. */
    remove(path: string, trash?: boolean): Promise<void>;
    move(from: string, to: string): Promise<void>;
    list(path: string): Promise<Entry[]>;
  };
  music: {
    /** The sound files under these folders and files. */
    find(paths: string[]): Promise<{ path: string; bytes: number; changed: number }[]>;
    facts(path: string): Promise<FileFacts>;
    hash(path: string, ranges: Part[]): Promise<string>;
    /** Copies a part of a file into one of its own: a cover. */
    extract(path: string, part: Part, to: string): Promise<void>;
    study(path: string, lines: Line[], out: string): Promise<Study>;
    /** Which of these fingerprints are this recording, and where they begin in it. */
    compare(mine: string, theirs: Record<string, string[]>): Promise<Record<string, number>>;
    /** A picture as a JPEG no larger than `most`, base64. */
    picture(path: string, most: number): Promise<string | null>;
  };
  sound: { open(path: string, o: { at: number; play: boolean; loop?: number }): Promise<number>; play(): void; pause(): void; seek(t: number): void; volume(v: number): void; equalise(bands: number[], on: boolean): void; close(): void };
  web: {
    text(url: string): Promise<{ status: number; text: string }>;
    /** `most` bytes at most. */
    file(url: string, to: string, most: number): Promise<{ status: number; type: string; bytes: number; sha256: string }>;
  };
  agents: {
    status(): Promise<Agent[]>;
    open(o: { with: AgentId; system: string; model?: string; effort?: string }): Promise<{ say(parts: Said[], onText: (soFar: string) => void, onLook?: (l: Look) => void): Promise<{ text: string; limits: Limits | null }>; close(): void }>;
  };
}
