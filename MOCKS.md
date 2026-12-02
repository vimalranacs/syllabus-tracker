# Adding mock tests

Mock tests are stored as **static JSON files**, not inside the JavaScript bundle
and not in Firestore. This keeps the app fast even with hundreds of mocks.

## How it works

| Step | Location |
|---|---|
| Source of truth | `src/data/mocks/<mockId>.json` |
| Validation + build | `scripts/build-mocks.mjs` |
| Generated runtime files | `public/mocks/<mockId>.json` and `public/mocks/index.json` |
| Runtime loading | `src/mocks/registry.ts` |

`public/mocks/` is generated and git-ignored. The script runs automatically
before `npm run dev` and `npm run build`.

At runtime:

1. The Mocks page fetches the small `mocks/index.json`.
2. Opening a test fetches only that test's JSON file.
3. The mock JSON is cached in memory for the rest of the session.

The main bundle therefore stays roughly the same size whether you have 8 mocks
or 800.

## Add a new mock

1. Create a file in `src/data/mocks/`, for example
   `src/data/mocks/indian-economy-100.json`.
2. Set `"mockId"` to exactly the file name without `.json`
   (`indian-economy-100`).
3. Run `npm run dev` or `npm run build` locally to validate it.
4. Commit and push. Netlify runs `npm run build`, regenerates the index, and
   deploys the new file.

There is **no registry file to edit** and no code change required.

You can also add the JSON file directly through the GitHub web UI and commit it;
the Netlify build will generate the index.

To regenerate the index manually without starting the app:

```bash
npm run mocks:index
```

## JSON schema

```json
{
  "mockId": "indian-economy-100",
  "title": "Indian Economy",
  "category": "Indian Economy",
  "description": "100 MCQs on basics, planning, banking, budget and current economic issues.",
  "secondsPerQuestion": 51,
  "tags": ["economy", "prelims"],
  "questions": [
    {
      "id": "ECO-Q1",
      "question": "Which body prepares the Union Budget?",
      "options": [
        { "id": "a", "text": "Reserve Bank of India" },
        { "id": "b", "text": "Ministry of Finance" },
        { "id": "c", "text": "NITI Aayog" },
        { "id": "d", "text": "Finance Commission" }
      ],
      "correctOption": "b",
      "topic": "Easy",
      "explanation": "The Department of Economic Affairs in the Ministry of Finance prepares the Union Budget."
    }
  ]
}
```

### Required fields

- `mockId` — must match the file name exactly.
- `title` — shown on the mock card and runner.
- `category` — used to group mocks on the Mocks page.
- `secondsPerQuestion` — total time is `questions.length × secondsPerQuestion`.
- `questions` — non-empty array.

### Each question

- `id` — unique within the mock (for example `ECO-Q1`).
- `question` — question text. Multi-line statement questions should be written
  as one string.
- `options` — at least two `{ "id", "text" }` objects.
- `correctOption` — must match one of the option ids.
- Optional: `explanation`, `topic`, `difficulty`, `tags`, `source`, `year`.

The build script rejects duplicate mock ids, duplicate question ids, duplicate
option ids, empty text, and a `correctOption` that does not exist. A failed
validation stops the build with the exact file and question number.

## Why not Firebase for mocks?

Firestore is the right place for **per-user data** (progress, attempts, notes),
which is what the app already uses it for. Mock question banks are shared,
read-only reference content, so static files are a better fit:

- Served from the Netlify CDN with normal HTTP caching.
- No Firestore reads or quota usage each time someone opens a mock.
- No 1 MiB Firestore document limit.
- Easy to diff, review and version in Git.
- A broken mock cannot take down the rest of the catalogue.

If you later want to publish mocks **without a redeploy**, the clean upgrade is
Firebase Storage for the JSON files plus a small Firestore (or Storage) index.
Keep the same `listMocks()` / `loadMock()` interface in
`src/mocks/registry.ts`; only the fetch source changes. Avoid putting each
question in its own Firestore document — store one mock per file/document and
load it on demand.

## Adding hundreds of mocks

- Keep one file per mock, named `<mockId>.json`.
- Use the same category string for mocks that should group together.
- The index is the only thing loaded up front. At roughly 300 bytes per entry,
  1,000 mocks produce an index of about 300 KB uncompressed (much less gzipped).
- If the catalogue eventually grows past a few thousand entries, split the
  index by category or paginate it. The runner/result pages do not need to
  change.
