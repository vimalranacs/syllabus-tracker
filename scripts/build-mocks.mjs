/**
 * Builds the runtime mock catalogue.
 *
 * Source of truth:  src/data/mocks/*.json
 * Runtime output:   public/mocks/<mockId>.json  +  public/mocks/index.json
 *
 * Run automatically before `npm run dev` and `npm run build`, or manually with:
 *   npm run mocks:index
 *
 * To add a mock, just drop a valid JSON file into src/data/mocks/. No registry
 * or code change is needed.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const sourceDir = path.join(root, 'src', 'data', 'mocks');
const outputDir = path.join(root, 'public', 'mocks');
const INDEX_VERSION = 1;

function fail(message) {
  throw new Error(message);
}

function requireString(value, field, file) {
  if (typeof value !== 'string' || !value.trim()) {
    fail(`${file}: "${field}" must be a non-empty string`);
  }
  return value.trim();
}

function validateMock(raw, file) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    fail(`${file}: expected a JSON object`);
  }

  const mockId = requireString(raw.mockId, 'mockId', file);
  const expectedFile = `${mockId}.json`;
  if (file !== expectedFile) {
    fail(`${file}: "mockId" is "${mockId}", so the file must be named "${expectedFile}"`);
  }

  const title = requireString(raw.title, 'title', file);
  const category = requireString(raw.category, 'category', file);
  const secondsPerQuestion = Number(raw.secondsPerQuestion);
  if (!Number.isFinite(secondsPerQuestion) || secondsPerQuestion <= 0) {
    fail(`${file}: "secondsPerQuestion" must be a positive number`);
  }

  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    fail(`${file}: "questions" must be a non-empty array`);
  }

  const questionIds = new Set();
  for (let i = 0; i < raw.questions.length; i++) {
    const q = raw.questions[i];
    const label = `${file} question #${i + 1}`;
    if (!q || typeof q !== 'object' || Array.isArray(q)) {
      fail(`${label}: expected an object`);
    }

    const id = requireString(q.id, 'id', label);
    if (questionIds.has(id)) fail(`${label}: duplicate question id "${id}"`);
    questionIds.add(id);

    requireString(q.question, 'question', label);

    if (!Array.isArray(q.options) || q.options.length < 2) {
      fail(`${label}: "options" must contain at least two options`);
    }

    const optionIds = new Set();
    for (const option of q.options) {
      if (!option || typeof option !== 'object') fail(`${label}: invalid option`);
      const optionId = requireString(option.id, 'option.id', label).toLowerCase();
      if (optionIds.has(optionId)) fail(`${label}: duplicate option id "${optionId}"`);
      optionIds.add(optionId);
      requireString(option.text, 'option.text', label);
    }

    const correct = requireString(q.correctOption, 'correctOption', label).toLowerCase();
    if (!optionIds.has(correct)) {
      fail(`${label}: correctOption "${correct}" does not match any option id`);
    }
  }

  return {
    mockId,
    title,
    category,
    ...(raw.subject ? { subject: raw.subject } : {}),
    description: typeof raw.description === 'string' ? raw.description.trim() : undefined,
    secondsPerQuestion,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(t => typeof t === 'string') : undefined,
    questions: raw.questions,
  };
}

async function main() {
  await fs.mkdir(sourceDir, { recursive: true });
  await fs.mkdir(outputDir, { recursive: true });

  const entries = await fs.readdir(sourceDir, { withFileTypes: true });
  const files = entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
    .map(entry => entry.name)
    .sort();

  if (files.length === 0) {
    fail(`No mock JSON files found in ${sourceDir}`);
  }

  const mocks = [];
  const seenIds = new Set();

  for (const file of files) {
    const raw = JSON.parse(await fs.readFile(path.join(sourceDir, file), 'utf8'));
    const mock = validateMock(raw, file);
    if (seenIds.has(mock.mockId)) fail(`Duplicate mockId "${mock.mockId}"`);
    seenIds.add(mock.mockId);

    mocks.push({
      mockId: mock.mockId,
      title: mock.title,
      category: mock.category,
      ...(mock.subject ? { subject: mock.subject } : {}),
      description: mock.description,
      secondsPerQuestion: mock.secondsPerQuestion,
      questionCount: mock.questions.length,
      totalSeconds: mock.questions.length * mock.secondsPerQuestion,
      tags: mock.tags,
    });

    // Write a compact runtime copy. Source files stay readable.
    await fs.writeFile(
      path.join(outputDir, `${mock.mockId}.json`),
      JSON.stringify({
        mockId: mock.mockId,
        title: mock.title,
        category: mock.category,
        ...(mock.subject ? { subject: mock.subject } : {}),
        ...(mock.description ? { description: mock.description } : {}),
        secondsPerQuestion: mock.secondsPerQuestion,
        ...(mock.tags ? { tags: mock.tags } : {}),
        questions: mock.questions,
      }),
      'utf8'
    );
  }

  mocks.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));

  await fs.writeFile(
    path.join(outputDir, 'index.json'),
    JSON.stringify({ version: INDEX_VERSION, mocks }),
    'utf8'
  );

  // Remove stale generated mock files so deleted/renamed mocks do not linger.
  const keep = new Set(['index.json', ...mocks.map(m => `${m.mockId}.json`)]);
  for (const entry of await fs.readdir(outputDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json') && !keep.has(entry.name)) {
      await fs.unlink(path.join(outputDir, entry.name));
    }
  }

  console.log(
    `[mocks] ${mocks.length} mock${mocks.length === 1 ? '' : 's'} indexed ` +
      `(${mocks.reduce((sum, m) => sum + m.questionCount, 0)} questions)`
  );
}

main().catch(error => {
  console.error(`\n[mocks] Build failed: ${error.message}\n`);
  process.exit(1);
});
