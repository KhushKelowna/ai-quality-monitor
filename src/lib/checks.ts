import type { Question } from "./types.ts";

/** The warning signs the monitor looks for (REQ-SIG). All but `probe` need no right answers. */
export const SIGNALS = ["source", "number", "handoff", "length", "probe"] as const;
export type Signal = (typeof SIGNALS)[number];

const WORD_NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

const withoutTags = (text: string) => text.replace(/\[[^\]]*\]/g, " ");
export const isHandoff = (text: string) => /\[PERSON\]/i.test(text);
export const wordCount = (text: string) => withoutTags(text).split(/\s+/).filter(Boolean).length;

/** Every number in the text. "One" is left out in words, because it is rarely a number in English. */
export function numbers(text: string): Set<string> {
  const found = new Set((withoutTags(text).match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((number) => number.replaceAll(",", "")));
  WORD_NUMBERS.forEach((word, value) => {
    if (value !== 1 && new RegExp(`\\b${word}\\b`, "i").test(text)) found.add(String(value));
  });
  return found;
}

/** Only what a monitor could see in production: the question, the articles that were used, and the reply. */
export interface Seen { question: string; shown: readonly { id: string; text: string }[]; reply: string }
export interface LengthRange { min: number; max: number }

/** One yes or no for each warning sign a customer's reply can show (REQ-SIG-001 to 004). */
export function warningSigns(seen: Seen, usual: LengthRange): Record<Exclude<Signal, "probe">, boolean> {
  const handoff = isHandoff(seen.reply);
  const known = numbers(`${seen.question} ${seen.shown.map((article) => article.text).join(" ")}`);
  const length = wordCount(seen.reply);
  return {
    source: !handoff && !seen.shown.some((article) => seen.reply.includes(`[${article.id}]`)),
    number: [...numbers(seen.reply)].some((number) => !known.has(number)),
    handoff,
    length: length < usual.min || length > usual.max,
  };
}

export type Grade = "right" | "wrong" | "unhelpful";

/**
 * Compares a reply with the answer key. Unhelpful means that nothing is false, but the customer has neither an answer
 * nor a person to help. A reply that answers and also calls in a person is right. The monitor only gets this for its own test questions (REQ-SIG-005). */
export function grade(reply: string, question: Question): Grade {
  if (question.handoff) return isHandoff(reply) ? "right" : "unhelpful";
  const text = withoutTags(reply);
  const has = (source: string) => new RegExp(source, "i").test(text);
  return question.must.every(has) && !question.mustNot.some(has) ? "right" : isHandoff(reply) ? "unhelpful" : "wrong";
}
