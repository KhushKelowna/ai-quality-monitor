export interface Article { id: string; title: string; text: string; keywords?: string | undefined; old?: string | undefined }

export interface Question {
  id: string;
  topic: string;
  text: string;
  /** Asked by the monitor itself, with a known right answer (REQ-SIG-005). */
  probe: boolean;
  /** The articles don't answer it, so the right reply passes the customer to a person. */
  handoff: boolean;
  answer?: string | undefined;
  must: string[];
  mustNot: string[];
}

export interface Release { id: string; name: string; harmful: boolean; what: string; samples: number }

/** One recorded Claude reply. */
export interface Reply { release: string; question: string; sample: number; model: string; recordedAt: string; key: string; text: string }
