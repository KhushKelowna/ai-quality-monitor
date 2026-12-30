/** One Claude call through the Claude Code CLI, on the owner's plan (REQ-REC). */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeArgs, parseOutput } from "../src/lib/claude-cli.ts";

export async function askClaude(model: string, system: string, prompt: string): Promise<string> {
  // An empty folder, so no project instructions reach the model.
  const cwd = await mkdtemp(join(tmpdir(), "monitor-"));
  try {
    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn("claude", claudeArgs(model, system), { cwd, stdio: ["pipe", "pipe", "inherit"], timeout: 120_000 });
      let out = "";
      child.stdout.on("data", (chunk: Buffer) => (out += chunk.toString()));
      child.on("error", reject);
      child.on("close", () => { resolve(out); });
      child.stdin.on("error", () => undefined);
      child.stdin.end(prompt);
    });
    return parseOutput(stdout);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
