# ai-quality-monitor

Watches an AI assistant after release and raises an alert when its replies get worse. Read `docs/requirements.md`
first and update it when behaviour changes. Test names carry its ids.

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run site`. All must pass before a pull request.
- `npm run measure [-- --replies]` prints how fast each release is noticed, and the replies behind it.
- `replies/` is recorded by Claude, never edited by hand. A changed prompt, article or question needs new replies: label
  the pull request `record`. Only missing replies are recorded.
- Pull request checks never call a model. The live check makes 8 short calls a day on the owner's Claude plan. Never
  use an API key, and ask before adding calls.
- Never change the answer key, a limit or a release to make a result look better. Say in the pull request why it changed.
- The monitor must not see the answer key of customers' questions (REQ-SIG-005).
- `src/lib/` has no file, network or model access, and runs in the browser too. Validate outside input with zod in
  `data.ts`, `live.ts` and `claude-cli.ts`, which stay out of the browser bundle.
- Everything is made up. No real company data. Ask before adding a dependency.
