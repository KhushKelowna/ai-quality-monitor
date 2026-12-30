import { createHash } from "node:crypto";
import { z } from "zod";

/** CLI arguments for one call without tools, settings or memory (REQ-REC-002). The prompt goes on stdin. */
export function claudeArgs(model: string, system: string): string[] {
  return ["-p", "--output-format", "json", "--model", model, "--system-prompt", system, "--tools", "", "--strict-mcp-config", "--no-session-persistence"];
}

const Output = z.object({ is_error: z.boolean(), subtype: z.string().optional(), result: z.string().optional() });

/** The reply in the CLI's JSON output. Throws when there is none, so a failed call is never taken for a reply (REQ-REC-003). */
export function parseOutput(stdout: string): string {
  let data: unknown;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error(`Claude's output is not JSON: ${stdout.trim().slice(0, 200)}`);
  }
  const output = Output.parse(data);
  if (output.is_error) throw new Error(`Claude returned an error (${output.subtype ?? "unknown"}): ${output.result ?? ""}`);
  const text = (output.result ?? "").trim();
  if (text === "") throw new Error("Claude returned an empty reply");
  return text;
}

/** Changes whenever the model or anything it was given changes (REQ-REC-001). */
export function callKey(model: string, system: string, prompt: string): string {
  return createHash("sha256").update(JSON.stringify([model, system, prompt])).digest("hex").slice(0, 16);
}

/** Refuses a paid API key (REQ-REC-004). */
export function checkEnvironment(env: Readonly<Record<string, string | undefined>>): void {
  if (env["ANTHROPIC_API_KEY"]) throw new Error("ANTHROPIC_API_KEY is set. This project runs on a Claude plan only.");
  if (!env["CLAUDE_CODE_OAUTH_TOKEN"]) throw new Error("Add the CLAUDE_CODE_OAUTH_TOKEN repository secret first (run `claude setup-token` to make one).");
}
