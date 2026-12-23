// The Claude Code on this computer as a Session (make/maker.ts), the way the app reaches it through ThreeRT.local.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MakeError, type Part, type Session } from "../make/maker.ts";

export function claude(system: string, o: { model?: string; effort?: string } = {}): Session & { close(): void; used: { output: number; turns: number } } {
  const p = spawn("claude", ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--permission-prompts", "none", "--model", o.model ?? "opus", "--effort", o.effort ?? "medium", "--system-prompt", system], { cwd: mkdtempSync(join(tmpdir(), "orgel-")), stdio: ["pipe", "pipe", "pipe"] });
  let text = "", err = "", turn: { onText(s: string): void; ok(s: string): void; no(e: Error): void } | null = null;
  const used = { output: 0, turns: 0 };
  p.stderr.on("data", (d) => (err += d));
  p.on("exit", (c) => turn?.no(new MakeError(err.trim() || `claude ended (${c})`, "session")));
  createInterface({ input: p.stdout }).on("line", (l) => {
    let e: any; try { e = JSON.parse(l); } catch { return; }
    if (e.type === "stream_event" && e.event?.type === "content_block_delta" && e.event.delta?.type === "text_delta") { text += e.event.delta.text; turn?.onText(text); }
    if (e.type === "result") { used.output += e.usage?.output_tokens ?? 0; used.turns++; const t = turn; turn = null; if (e.is_error) t?.no(new MakeError(String(e.result ?? e.subtype), "session")); else t?.ok(text || String(e.result ?? "")); }
  });
  return {
    used, close: () => void p.kill(),
    say: (parts: Part[], onText) => new Promise((ok, no) => {
      text = ""; turn = { onText, ok, no };
      p.stdin.write(JSON.stringify({ type: "user", message: { role: "user", content: parts.map((x) => (x.type === "text" ? x : { type: "image", source: { type: "base64", media_type: x.mime, data: x.data } })) } }) + "\n");
    }),
  };
}
