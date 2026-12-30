import type { Signal } from "./checks.ts";

/** How the page names each warning sign, what it means, and where to look first. */
export const SIGN_WORDS: Record<Signal, { name: string; means: string; look: string }> = {
  source: { name: "No source given", means: "The reply names none of the help articles it was given.", look: "Look first at what changed in the instructions. They ask for a source in every reply." },
  number: { name: "Unknown number", means: "The reply has a price, a time or another number that is in neither the articles nor the question.", look: "Look first at the instructions. The assistant is using numbers it was never given." },
  handoff: { name: "Passed to a person", means: "The assistant says it can’t answer, and passes the customer on.", look: "Look first at the article search. The assistant isn’t getting what it needs to answer." },
  length: { name: "Unusual length", means: "The reply is much longer or shorter than the approved version’s replies.", look: "Look first at what changed in the instructions or the model." },
  probe: { name: "Failed test question", means: "After every 100 replies, the monitor asks eight questions of its own. It knows the right answers to those.", look: "Look first at the help articles. Compare them with today’s prices and rules." },
};
