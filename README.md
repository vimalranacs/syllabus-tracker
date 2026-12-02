# UPPSC RO/ARO Syllabus Tracker

A private study tracker for the UPPSC RO/ARO syllabus. Each Firebase Auth account
gets its own progress, notes, revisions, custom topics, mock attempts and settings.

## Local setup

1. Copy `.env.example` to `.env` and fill in the six `VITE_FIREBASE_*` values from
   Firebase project settings. Never commit `.env` or `netlify.env`.
2. Install dependencies and start Vite:

   ```bash
   npm install
   npm run dev
   ```

3. Without Firebase configuration, a development-only local mode uses the fixed
   user id `local` and browser storage. Local mode is never enabled in a
   production build unless `VITE_LOCAL_MODE=true` is set deliberately.

## Checks

```bash
npm run lint
npx tsc -b
npm run build
```

`npm run build` regenerates `public/mocks/` from `src/data/mocks/*.json` first.

## Authentication and data

- Sign-in uses Firebase email/password accounts. The Firebase Auth UID is the
  student id used in Firestore (`students/{uid}/...`).
- Firestore rules in `firestore.rules` allow access only to the signed-in owner.
- Shared syllabus and mock questions stay static; only per-user data lives in
  Firestore.
- Deploy rules with `firebase deploy --only firestore:rules`, and indexes with
  `firebase deploy --only firestore:indexes`.

## Migrating the two legacy accounts

The old `students/student_main` and `students/student_alkarana` documents are
copied to the new Auth UID documents. The script is copy-only and never deletes
legacy data.

```bash
npm i --no-save firebase-admin
copy scripts/migration-map.example.json scripts/migration-map.local.json
# Fill in the two real Auth UIDs, then:
node scripts/migrate-students.mjs            # read-only dry run
node scripts/migrate-students.mjs --apply    # copy
```

Provide credentials through `GOOGLE_APPLICATION_CREDENTIALS` or
`--service-account <path>`; keep that file outside the repository. Remove the
legacy documents manually only after two weeks of successful use.

## Mock tests

Mock-test JSON files live in `src/data/mocks/` and are served as static files on
demand. To add a mock, drop a valid JSON file into that folder — no registry or
code edit is needed. See [MOCKS.md](./MOCKS.md) for the schema, validation rules
and deployment workflow.
