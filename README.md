# AI quality monitor

**[Try the demo](https://khushkelowna.github.io/ai-quality-monitor/)**

An AI assistant can pass every test before release and still get worse afterwards. Someone shortens its instructions, a
search breaks, or old documents come back. This project watches the replies after release and raises an alert.

The assistant answers customers of a made-up online plant shop. On the page you release a new version, watch the replies
go out, see whether the alarm goes off, and roll back.

## Results

Each version was released 300 times in simulated traffic, for up to 2,000 replies.

| Version | Alert raised | Replies until the alert | First sign |
|---|---|---|---|
| Instructions cut down | 100% | 8 | No source given |
| Search returns the wrong articles | 100% | 15 | Passed to a person |
| Articles cut short | 100% | 27 | Passed to a person |
| Last year's articles | 100% | 300 | Failed test question |
| Friendlier wording (harmless) | 0% | | |
| A sale week (harmless) | 2% | | |
| No change (harmless) | 0% | | |

- **The worst fault looks healthy.** With last year's articles, the replies name their source and use its numbers, but 8 of
  20 are wrong. Only the monitor's own test questions caught this version. Without them it was caught in 0 of 300.
- **The first monitor cried wolf.** It raised an alert in every healthy rehearsal, because its limits trusted a small sample
  and one test question failed a right answer. The limits now allow for small samples, and were tested on healthy replies
  recorded after that change.

## What is live, recorded and simulated

- **Live:** once a day, the approved version answers 8 test questions. Results go to the `live-data` branch, and a new alert
  opens an issue. If every answer turns wrong at once, that takes two days.
- **Recorded:** all replies in `replies/` are real ones from Claude Haiku 5.5. Each version really changes what Claude is given.
- **Simulated:** the traffic. It is drawn at random from the recorded replies.

There are 20 customer questions, and each new version was recorded once. A real service would have more variety, and a real
monitor would be slower and noisier. Claude wrote the answer key, and no person has checked it.

## How the alarm works

Every reply is checked in plain code, without a second AI, for four warning signs: no source, a number that is in neither
the articles nor the question, a hand-off to a person, and an unusual length. After every 100 replies the monitor also asks
8 questions with known answers. Each sign has a [CUSUM](https://en.wikipedia.org/wiki/CUSUM) score, which rises with each
sighting and falls without one. The alarm goes off at a limit that simulation sets to at most 1 false alarm in 100 healthy
stretches. The rules are in [docs/requirements.md](docs/requirements.md).

## Run it

```sh
npm ci
npm test
npm run measure   # the table above
npm run site      # builds the page into site/
```

Nothing here needs a model. New recordings and the live check use Claude Code on a Claude plan, in GitHub Actions.

Built with [Claude Code](https://claude.com/claude-code). MIT license. The font is Schibsted Grotesk (OFL).
