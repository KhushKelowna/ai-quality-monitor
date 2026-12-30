import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArticles, parseQuestions, parseReleases, parseReplies } from "../src/lib/data.ts";
import type { Reply } from "../src/lib/types.ts";

export const ROOT = join(import.meta.dirname, "..");
const read = (file: string) => readFile(join(ROOT, file), "utf8");

export async function loadData() {
  const [articles, questions, releases] = await Promise.all([read("data/articles.yaml"), read("data/questions.yaml"), read("data/releases.yaml")]);
  return { articles: parseArticles(articles), questions: parseQuestions(questions), releases: parseReleases(releases) };
}

const repliesFile = (release: string) => `replies/${release}.json`;

export async function loadReplies(release: string): Promise<Reply[]> {
  return parseReplies(await read(repliesFile(release)).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "[]";
    throw error;
  }));
}

export async function saveReplies(release: string, replies: Reply[]): Promise<void> {
  const sorted = [...replies].sort((a, b) => a.question.localeCompare(b.question) || a.sample - b.sample);
  await writeFile(join(ROOT, repliesFile(release)), `${JSON.stringify(sorted, null, 1)}\n`);
}
