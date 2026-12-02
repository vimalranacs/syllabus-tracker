#!/usr/bin/env node
/**
 * Copies legacy student data to Firebase Auth UID documents.
 *
 * MIGRATION IS COPY-ONLY. This script never deletes or rewrites a legacy
 * document, so the old data stays available until it is removed manually
 * after the agreed two-week observation period.
 *
 * Prerequisites (local machine only, never committed):
 *   1. Firebase Auth email/password users exist for both people.
 *   2. scripts/migration-map.local.json maps every legacy id to an Auth UID.
 *   3. A service-account JSON file is available outside the repository, or at
 *      one of the git-ignored paths below.
 *   4. firebase-admin is installed without saving it: npm i --no-save firebase-admin
 *
 * Usage:
 *   node scripts/migrate-students.mjs                      # dry run
 *   node scripts/migrate-students.mjs --apply              # copy data
 *   node scripts/migrate-students.mjs --apply --overwrite  # replace target docs
 *
 * Map format (scripts/migration-map.local.json):
 *   {
 *     "student_main": "<firebase-auth-uid>",
 *     "student_alkarana": "<firebase-auth-uid>"
 *   }
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

function parseArgs(argv) {
  const parsed = { apply: false, overwrite: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') parsed.apply = true;
    else if (arg === '--overwrite') parsed.overwrite = true;
    else if (arg === '--map') parsed.map = argv[++i];
    else if (arg === '--service-account') parsed.serviceAccount = argv[++i];
    else if (arg === '--help' || arg === '-h') parsed.help = true;
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exitCode = 1;
      parsed.help = true;
    }
  }
  return parsed;
}

function resolveFile(candidate) {
  return path.isAbsolute(candidate) ? candidate : path.resolve(REPO_ROOT, candidate);
}

function loadJson(file, label) {
  if (!fs.existsSync(file)) {
    throw new Error(`${label} not found at ${file}`);
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error.message}`);
  }
}

function normalizeMap(raw) {
  const entries = Array.isArray(raw)
    ? raw.map(item => [item.legacyStudentId, item.uid])
    : Object.entries(raw);

  const mapping = [];
  const seenLegacy = new Set();
  const seenUid = new Set();

  for (const [legacyStudentId, uid] of entries) {
    const legacy = String(legacyStudentId || '').trim();
    const target = String(uid || '').trim();

    if (!legacy || !target) {
      throw new Error('Every map entry needs a legacy student id and a Firebase Auth UID.');
    }
    if (legacy === target) {
      throw new Error(`Legacy id "${legacy}" cannot also be the target UID.`);
    }
    if (seenLegacy.has(legacy)) {
      throw new Error(`Legacy id "${legacy}" appears more than once in the map.`);
    }
    if (seenUid.has(target)) {
      throw new Error('Two legacy ids point at the same Firebase Auth UID.');
    }
    seenLegacy.add(legacy);
    seenUid.add(target);
    mapping.push({ legacy, target });
  }

  if (mapping.length === 0) throw new Error('The migration map is empty.');
  return mapping;
}

async function loadAdmin(serviceAccountPath) {
  let admin;
  try {
    admin = await import('firebase-admin');
  } catch {
    throw new Error(
      'firebase-admin is not installed. Run: npm i --no-save firebase-admin'
    );
  }

  if (serviceAccountPath) {
    const serviceAccount = loadJson(serviceAccountPath, 'Service-account file');
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  } else {
    // Uses GOOGLE_APPLICATION_CREDENTIALS or the local gcloud login.
    admin.initializeApp();
  }

  return admin;
}

/** Copies documents in chunks so large histories do not hit batch limits. */
function makeBatchWriter(db) {
  let batch = db.batch();
  let pending = 0;
  const chunkSize = 400;
  const copied = [];
  const skipped = [];

  async function flush() {
    if (pending === 0) return;
    await batch.commit();
    batch = db.batch();
    pending = 0;
  }

  return {
    async write(targetRef, data, exists) {
      if (exists) {
        skipped.push(targetRef.path);
        return;
      }
      batch.set(targetRef, data);
      copied.push(targetRef.path);
      pending += 1;
      if (pending >= chunkSize) await flush();
    },
    flush,
    copied,
    skipped,
  };
}

async function copyCollection(db, sourceCol, targetCol, writer, overwrite) {
  const docs = await sourceCol.listDocuments();
  for (const sourceRef of docs) {
    const snapshot = await sourceRef.get();
    if (!snapshot.exists) continue;

    const targetRef = targetCol.doc(sourceRef.id);
    const targetSnapshot = await targetRef.get();
    const exists = targetSnapshot.exists && !overwrite;
    await writer.write(targetRef, snapshot.data(), exists);

    // The current app stores flat subcollections, but copying one extra level
    // keeps the migration safe if nested custom data was added manually.
    const nested = await sourceRef.listCollections();
    for (const nestedCol of nested) {
      await copyCollection(
        db,
        nestedCol,
        targetRef.collection(nestedCol.id),
        writer,
        overwrite
      );
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log('Usage: node scripts/migrate-students.mjs [--apply] [--overwrite] [--map FILE] [--service-account FILE]');
    console.log('Without --apply this is a read-only dry run.');
    return;
  }

  const mapPath = resolveFile(args.map || 'scripts/migration-map.local.json');
  const serviceAccountPath = args.serviceAccount
    ? resolveFile(args.serviceAccount)
    : process.env.GOOGLE_APPLICATION_CREDENTIALS
      ? resolveFile(process.env.GOOGLE_APPLICATION_CREDENTIALS)
      : null;

  const mapping = normalizeMap(loadJson(mapPath, 'Migration map'));
  const admin = await loadAdmin(serviceAccountPath);
  const db = admin.firestore();

  console.log(`Mode: ${args.apply ? 'APPLY (copy only)' : 'DRY RUN (no writes)'}`);
  console.log(`Mappings: ${mapping.length}`);
  console.log(`Overwrite existing target documents: ${args.overwrite ? 'yes' : 'no'}`);

  let totalDocuments = 0;
  let totalCopied = 0;
  let totalSkipped = 0;

  for (const { legacy, target } of mapping) {
    console.log(`\n${legacy} -> ${target}`);
    const legacyRef = db.doc(`students/${legacy}`);
    const targetRef = db.doc(`students/${target}`);
    const legacySnapshot = await legacyRef.get();

    if (!legacySnapshot.exists) {
      console.warn('  source document does not exist; skipped');
      continue;
    }

    const collections = await legacyRef.listCollections();
    let sourceDocuments = 0;
    for (const collection of collections) {
      const count = (await collection.listDocuments()).length;
      sourceDocuments += count;
      console.log(`  ${collection.id}: ${count} document(s)`);
    }
    totalDocuments += sourceDocuments;

    if (!args.apply) continue;

    const targetSnapshot = await targetRef.get();
    const legacyFields = legacySnapshot.data() || {};
    const parentExists = targetSnapshot.exists && !args.overwrite;

    if (!parentExists) {
      await targetRef.set(
        {
          ...legacyFields,
          legacyStudentId: legacy,
          migratedFrom: `students/${legacy}`,
          migratedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      totalCopied += 1;
    } else {
      totalSkipped += 1;
    }

    const writer = makeBatchWriter(db);
    for (const collection of collections) {
      await copyCollection(
        db,
        collection,
        targetRef.collection(collection.id),
        writer,
        args.overwrite
      );
    }
    await writer.flush();

    totalCopied += writer.copied.length;
    totalSkipped += writer.skipped.length;
    console.log(`  copied ${writer.copied.length}, skipped ${writer.skipped.length} existing`);
  }

  console.log('\nSummary');
  console.log(`  source documents found: ${totalDocuments}`);
  if (args.apply) {
    console.log(`  documents copied: ${totalCopied}`);
    console.log(`  documents skipped (already existed): ${totalSkipped}`);
    console.log('  legacy documents were not modified or deleted');
  } else {
    console.log('  no documents written (dry run)');
  }
}

main().catch(error => {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
});
