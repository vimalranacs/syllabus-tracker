import type { ProgressEntry, SyllabusNode } from '../types';

export interface Recommendation {
  node: SyllabusNode;
  reason: string;
  kind: 'continue' | 'next' | 'start';
}

export interface StudyFocus {
  subjectNode: SyllabusNode;
  title: string;
}

function leavesUnder(node: SyllabusNode): SyllabusNode[] {
  const leaves: SyllabusNode[] = [];
  const walk = (current: SyllabusNode) => {
    if (current.children.length === 0) {
      leaves.push(current);
      return;
    }
    for (const child of current.children) walk(child);
  };
  walk(node);
  return leaves;
}

/** Every depth-2 subject node, in syllabus order. */
function subjectNodes(tree: SyllabusNode[]): SyllabusNode[] {
  const subjects: SyllabusNode[] = [];
  for (const stage of tree) {
    for (const paper of stage.children) {
      for (const subject of paper.children) subjects.push(subject);
    }
  }
  return subjects;
}

/**
 * Focus candidates are subjects and their major-topic branches. A branch only
 * qualifies when it has children, so we never latch onto a single leaf topic.
 */
function focusCandidates(tree: SyllabusNode[]): SyllabusNode[] {
  const candidates: SyllabusNode[] = [];
  for (const subject of subjectNodes(tree)) {
    candidates.push(subject);
    for (const major of subject.children) {
      if (major.children.length > 0) candidates.push(major);
    }
  }
  return candidates;
}

/**
 * The branch the student is most actively working through. In-progress topics
 * count far more than completed ones. When two branches tie, the deeper (more
 * specific) one wins — so activity inside "Indian Polity" resolves to Polity
 * rather than the broader "General Studies".
 */
export function detectFocus(
  tree: SyllabusNode[],
  progress: Record<string, ProgressEntry>,
  getDisplayTitle: (node: SyllabusNode) => string
): StudyFocus | null {
  let best: { node: SyllabusNode; score: number } | null = null;

  for (const candidate of focusCandidates(tree)) {
    let inProgress = 0;
    let completed = 0;
    for (const leaf of leavesUnder(candidate)) {
      const status = progress[leaf.id]?.status;
      if (status === 'in_progress') inProgress += 1;
      else if (status === 'completed') completed += 1;
    }
    const score = inProgress * 100 + completed * 10;
    if (score <= 0) continue;

    if (
      !best ||
      score > best.score ||
      (score === best.score && candidate.depth > best.node.depth)
    ) {
      best = { node: candidate, score };
    }
  }

  if (!best) return null;
  return { subjectNode: best.node, title: getDisplayTitle(best.node) };
}

interface RecommendationOptions {
  tree: SyllabusNode[];
  progress: Record<string, ProgressEntry>;
  getDisplayTitle: (node: SyllabusNode) => string;
  /** Topics already planned for the target day, so we don't suggest duplicates. */
  plannedIds?: Set<string>;
  limit?: number;
}

/**
 * Builds a hierarchical "what to study next" list.
 * 1. Finish anything in progress under the current focus.
 * 2. Continue with the next unstarted topics in syllabus order.
 * 3. Fill the rest with fresh starting points from other subjects.
 */
export function getRecommendations({
  tree,
  progress,
  getDisplayTitle,
  plannedIds = new Set<string>(),
  limit = 6,
}: RecommendationOptions): { focus: StudyFocus | null; items: Recommendation[] } {
  const focus = detectFocus(tree, progress, getDisplayTitle);
  const items: Recommendation[] = [];
  const seen = new Set<string>();

  const push = (node: SyllabusNode, reason: string, kind: Recommendation['kind']) => {
    if (items.length >= limit || seen.has(node.id) || plannedIds.has(node.id)) return;
    seen.add(node.id);
    items.push({ node, reason, kind });
  };

  if (focus) {
    const ordered = leavesUnder(focus.subjectNode);

    // 1. Finish what is already in progress.
    for (const leaf of ordered) {
      if (progress[leaf.id]?.status === 'in_progress') {
        push(leaf, `Finish ${focus.title}`, 'continue');
      }
    }

    // 2. Continue immediately after the furthest active topic.
    let furthest = -1;
    ordered.forEach((leaf, index) => {
      const status = progress[leaf.id]?.status;
      if (status === 'in_progress' || status === 'completed') furthest = index;
    });
    for (let index = furthest + 1; index < ordered.length; index += 1) {
      const leaf = ordered[index];
      const status = progress[leaf.id]?.status;
      if (!status || status === 'not_started') {
        push(leaf, `Next in ${focus.title}`, 'next');
      }
    }

    // 3. Fall back to any unfinished topic in the same subject.
    for (const leaf of ordered) {
      const status = progress[leaf.id]?.status;
      if (status !== 'completed' && status !== 'out_of_syllabus') {
        push(leaf, `More from ${focus.title}`, 'next');
      }
    }
  }

  // 4. Fill remaining slots with starting points from other subjects.
  if (items.length < limit) {
    for (const subject of subjectNodes(tree)) {
      const isFocusBranch =
        focus &&
        (subject.id === focus.subjectNode.id ||
          focus.subjectNode.id.startsWith(subject.id + '::'));
      if (isFocusBranch) continue;
      const title = getDisplayTitle(subject);
      for (const leaf of leavesUnder(subject)) {
        if (items.length >= limit) break;
        const status = progress[leaf.id]?.status;
        if (status && status !== 'not_started') continue;
        push(leaf, `Start ${title}`, 'start');
      }
      if (items.length >= limit) break;
    }
  }

  return { focus, items };
}
