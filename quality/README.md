# The quality lab

It runs the real interview engine for 20 made-up clients and scores what comes out.
It never reads or saves a real project.

| Command                                         | What it does                                       |
| ----------------------------------------------- | -------------------------------------------------- |
| `npm run quality`                               | Runs every case and compares it with `report.json` |
| `SAVE=1 npm run quality`                        | The same, and keeps the result as `report.json`    |
| `ONLY=contradiction,correction npm run quality` | Runs some cases, without a comparison              |
| `MODEL=name npm run quality`                    | Tries another model for the interviewer            |

It needs `OPENAI_API_KEY` in `.env.local` and costs a few cents. `latest.json` has the newest run.

## How a case is judged

1. **Rules the backend guarantees**, such as evidence that is really there and the question
   limits. One broken rule fails the run at once.
2. **What the case expects**, such as a contradiction that must be noticed.
3. **The judge**: another model with its own instructions gives marks. Something critical,
   such as a requirement nobody asked for, fails the case whatever the marks are.

A case that fails on 2 or 3 gets two more tries. It fails when most tries fail. Otherwise it
needs a person to look. Weights and limits are at the top of `src/features/quality/score.ts`.

The run starts with work that has a known fault, to see whether the judge notices.

## The gate

`src/features/quality/lab.test.ts` runs in CI without a key. It fails when a prompt, model,
case or weight changed and `report.json` was not made again, or when that report blocks a
release. It does not notice changes to the engine's own code: run the lab after those too.

## What the score is not

It compares versions with each other. It is not a percentage of correct answers: nobody has
compared the judge with people's verdicts yet.
