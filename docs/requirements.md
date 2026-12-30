# Requirements

The assistant answers customers of a made-up online plant shop. The monitor watches its replies after release.

## The assistant (REQ-AST)

- **REQ-AST-001** Articles, questions, answer key and releases are in `data/`, all made up, and validated when loaded.
- **REQ-AST-002** Each question is answered from the three best matching help articles, found by a plain word search.
- **REQ-AST-003** A release is a real change to what Claude is given, never an edited reply.
- **REQ-AST-004** Search keywords and old article texts are never shown to Claude by the approved version.

## Recorded replies (REQ-REC)

- **REQ-REC-001** Each reply is stored with a key made from the model, instructions and prompt. A reply whose key no longer matches is recorded again, and the page can't be built without it.
- **REQ-REC-002** Claude gets no tools, settings or project instructions.
- **REQ-REC-003** A failed or empty call is never stored as a reply. Recording stops at the first failure.
- **REQ-REC-004** Calls use a Claude plan (`CLAUDE_CODE_OAUTH_TOKEN`). An API key is refused.

## Warning signs (REQ-SIG)

- **REQ-SIG-001** No source: the reply isn't passed to a person and names none of the articles it was given.
- **REQ-SIG-002** Unknown number: a number in the reply is in neither those articles nor the question.
- **REQ-SIG-003** Passed to a person.
- **REQ-SIG-004** Unusual length: more than 20% outside the shortest and longest healthy reply.
- **REQ-SIG-005** Failed test question: the monitor's own questions are graded with an answer key. The key of customers' questions is only used to measure the monitor, never by it.

## The alarm (REQ-DET)

- **REQ-DET-001** Each warning sign has a CUSUM score. It rises with each sign, falls with each reply without one, and never goes below zero. The alarm goes off at the limit.
- **REQ-DET-002** The usual rate is the highest rate that still fits three healthy samples (one-sided 95% limit), because a small sample can look better than the assistant is. A problem is 10 points above it or twice the rate, whichever is more.
- **REQ-DET-003** An alert says where the score last left zero, as an estimate of when the trouble began.
- **REQ-DET-004** Each limit is set by simulation so that at most 1 in 100 healthy stretches of 2,000 replies gives a false alarm.

## Pretend traffic (REQ-SIM)

- **REQ-SIM-001** Traffic is drawn at random from recorded replies. After every 100, the monitor asks its 8 test questions.
- **REQ-SIM-002** False alarms are measured on a fourth healthy sample that the limits never saw.
- **REQ-SIM-003** Random numbers are seeded, so results can be repeated.

## Measuring the monitor (REQ-MEA)

- **REQ-MEA-001** A rehearsal is 500 healthy replies, a release, then up to 2,000 more. It records whether and when the alarm went off, and how many bad (wrong or unhelpful) replies customers got first.
- **REQ-MEA-002** Each release is rehearsed 300 times. The page shows the share caught and the middle values. Rehearsals with an alarm before the release are left out.
- **REQ-MEA-003** Each faulty release is also rehearsed without the test questions, to show what they add.

## The live check (REQ-LIVE)

- **REQ-LIVE-001** Once a day, the approved version answers the 8 test questions live. One result is kept per day, on the `live-data` branch.
- **REQ-LIVE-002** The same alarm watches the answers, with at most 1 false alarm in 100 stretches of 90 days. A new alert opens a GitHub issue. It ends when right answers bring the score back to zero.
- **REQ-LIVE-003** A failed call ends that day's check with no result. More than 3 days without results is shown as "not enough results", never as fine.

## The page (REQ-SITE)

- **REQ-SITE-001** The page runs the same monitor code in the browser, and says what is live, recorded or simulated.
- **REQ-SITE-002** Every result on the page comes from the measurements made while building it.
