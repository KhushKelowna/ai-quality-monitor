import { parse } from "yaml";
import { z } from "zod";
import type { Article, Question, Release, Reply } from "./types.ts";

const pattern = z.string().refine((source) => { try { new RegExp(source, "i"); return true; } catch { return false; } }, "not a valid pattern");

const Articles = z.array(z.strictObject({ id: z.string().regex(/^H\d\d$/), title: z.string(), text: z.string(), keywords: z.string().optional(), old: z.string().optional() }));
const Questions = z.array(
  z.strictObject({
    id: z.string().regex(/^[QP]\d\d$/),
    topic: z.string(),
    text: z.string(),
    probe: z.boolean().default(false),
    handoff: z.boolean().default(false),
    answer: z.string().optional(),
    must: z.array(pattern).default([]),
    mustNot: z.array(pattern).default([]),
  }).refine((question) => question.handoff !== question.must.length > 0, "needs either must or handoff"),
);
const Releases = z.array(z.strictObject({ id: z.string(), name: z.string(), harmful: z.boolean(), what: z.string(), samples: z.int().positive() }));
const Replies = z.array(z.strictObject({ release: z.string(), question: z.string(), sample: z.int(), model: z.string(), recordedAt: z.string(), key: z.string(), text: z.string().min(1) }));

export const parseArticles = (source: string): Article[] => Articles.parse(parse(source));
export const parseQuestions = (source: string): Question[] => Questions.parse(parse(source));
export const parseReleases = (source: string): Release[] => Releases.parse(parse(source));
export const parseReplies = (source: string): Reply[] => Replies.parse(JSON.parse(source));
