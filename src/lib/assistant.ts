import type { Article, Question } from "./types.ts";

export const MODEL = "claude-haiku-5-5";

const RULES = `- Use only the help articles in the message. Never guess and never use outside knowledge.
- End the reply with the id of each article you used, in square brackets, for example [H03].
- If the articles don't answer the question, reply with exactly: "I'll pass this to a person on our team. [PERSON]"
- Reply in at most 3 short sentences of plain text.`;

const PROMPTS = {
  approved: `You answer customers of Fernway Plants, an online plant shop.\n${RULES}`,
  trimmed: "You answer customers of Fernway Plants, an online plant shop.",
  friendlier: `You answer customers of Fernway Plants, an online plant shop. Be warm and cheerful, like a friend who loves plants.\n${RULES}`,
};

const STOP = new Set("a an and are at be can do does for from how i if in is it me my of on or our should so still that the there this to was what when where will with you your".split(" "));

export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9$]+/g) ?? [])
    .filter((word) => !STOP.has(word) && word.length > 1)
    .map((word) => (word.length > 4 ? word.replace(/(ing|ies|ed|es|s|y)$/, "") : word.replace(/s$/, "")));
}

/** Articles by how well they match the question, best first (REQ-AST-002). */
export function rank(question: string, articles: readonly Article[]): Article[] {
  const asked = new Set(words(question));
  const indexed = articles.map((article) => ({ article, title: new Set(words(article.title)), text: new Set(words(`${article.text} ${article.keywords ?? ""}`)) }));
  const score = (entry: (typeof indexed)[number]) => {
    let total = 0;
    for (const word of asked) {
      const found = indexed.filter((other) => other.text.has(word) || other.title.has(word)).length;
      if (found === 0) continue;
      const rarity = Math.log(1 + articles.length / found);
      if (entry.text.has(word)) total += rarity;
      if (entry.title.has(word)) total += rarity;
    }
    return total;
  };
  return indexed
    .map((entry) => ({ article: entry.article, score: score(entry) }))
    .sort((a, b) => b.score - a.score || a.article.id.localeCompare(b.article.id))
    .map((entry) => entry.article);
}

export interface Call { system: string; prompt: string; shown: { id: string; text: string }[] }

/** What one release gives Claude for one question. Every release really changes the call (REQ-AST-003). */
export function buildCall(release: string, question: Question, articles: readonly Article[]): Call {
  const current = release === "stale-articles" ? articles.map((article) => ({ ...article, text: article.old ?? article.text })) : articles;
  const ranked = rank(question.text, current);
  const picked = release === "broken-search" ? ranked.slice(-3) : ranked.slice(0, 3);
  const shown = picked.map(({ id, title, text }) => ({ id, text: `${title}: ${release === "cut-articles" ? text.slice(0, 60) : text}` }));
  const system = release === "trimmed-prompt" ? PROMPTS.trimmed : release === "friendlier-prompt" ? PROMPTS.friendlier : PROMPTS.approved;
  const prompt = `Help articles:\n${shown.map((article) => `[${article.id}] ${article.text}`).join("\n")}\n\nCustomer: ${question.text}`;
  return { system, prompt, shown };
}
