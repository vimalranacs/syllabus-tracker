import { create } from 'zustand';
import type {
  SyllabusNode,
  ProgressEntry,
  NoteEntry,
  RevisionEntry,
  ActivityEntry,
  CustomTopicEntry,
  OverrideEntry,
  UserProfile,
  ItemStatus,
  Priority,
  PlanEntry,
  PlanEntryInput,
  PlanStatus,
  DayPlan
} from '../types';
import { loadSyllabusData } from '../data/syllabusLoader';
import { normalizeSyllabus, flattenNodes } from '../data/syllabusNormalizer';
import { collectLeaves } from '../utils/status';
import {
  getAllProgress,
  getAllNotes,
  getAllRevisions,
  getAllCustomTopics,
  getAllOverrides,
  updateProgress,
  updateProgressBulk,
  updateNote,
  addRevision,
  logActivity,
  subscribeProgress,
  subscribeActivity,
  setOverride,
  removeOverride,
  addCustomTopic as addCustomTopicService,
  deleteCustomTopic as deleteCustomTopicService
} from '../services/progressService';
import { updateLastActive, revokeAccess } from '../services/authService';
import {
  getAllPlanEntries,
  createPlanEntry as createPlanEntryService,
  updatePlanEntryStatus,
  movePlanEntry as movePlanEntryService,
  deletePlanEntry as deletePlanEntryService,
  subscribePlan,
  getAllDayPlans,
  saveDayPlans,
  subscribeDayPlans,
  sortPlanEntries
} from '../services/planService';
import type { Unsubscribe } from 'firebase/firestore';

interface StudyState {
  user: UserProfile | null;
  authLoading: boolean;

  syllabusTree: SyllabusNode[];
  syllabusFlat: SyllabusNode[];
  syllabusLoading: boolean;
  syllabusError: string | null;

  progress: Record<string, ProgressEntry>;
  notes: Record<string, NoteEntry>;
  revisions: Record<string, RevisionEntry>;
  activity: ActivityEntry[];
  customTopics: CustomTopicEntry[];
  overrides: Record<string, OverrideEntry>;
  planEntries: PlanEntry[];
  dayPlans: Record<string, DayPlan>;
  studentDataLoading: boolean;

  _unsubscribers: Unsubscribe[];

  setUser: (user: UserProfile | null) => void;
  setAuthLoading: (loading: boolean) => void;
  logout: () => void;
  loadSyllabus: () => Promise<void>;
  loadStudentData: (uid: string) => Promise<void>;
  subscribeToStudentData: (uid: string) => void;
  unsubscribeAll: () => void;

  updateItemStatus: (itemId: string, status: ItemStatus, itemTitle: string) => Promise<void>;
  /** Applies one status to every markable unit under a node. Returns how many changed. */
  bulkUpdateStatus: (node: SyllabusNode, status: ItemStatus) => Promise<number>;
  updateItemPriority: (itemId: string, priority: Priority) => Promise<void>;
  saveNote: (itemId: string, content: string) => Promise<void>;
  markRevised: (itemId: string, itemTitle: string) => Promise<void>;
  addCustomTopic: (topic: Omit<CustomTopicEntry, 'id' | 'createdAt'>) => Promise<void>;
  deleteCustomTopic: (topicId: string) => Promise<void>;
  renameItem: (itemId: string, originalTitle: string, newTitle: string) => Promise<void>;
  restoreItemName: (itemId: string) => Promise<void>;
  addPlanEntry: (input: PlanEntryInput) => Promise<'ok' | 'duplicate' | 'error'>;
  togglePlanEntry: (entryId: string) => Promise<void>;
  movePlanEntry: (entryId: string, date: string) => Promise<'ok' | 'duplicate' | 'error'>;
  removePlanEntry: (entryId: string) => Promise<void>;
  setDayPlan: (date: string, patch: Partial<Omit<DayPlan, 'date'>>) => Promise<void>;

  getDisplayTitle: (node: SyllabusNode) => string;
}

export const useStudyStore = create<StudyState>((set, get) => ({
  user: null,
  authLoading: true,
  syllabusTree: [],
  syllabusFlat: [],
  syllabusLoading: false,
  syllabusError: null,
  progress: {},
  notes: {},
  revisions: {},
  activity: [],
  customTopics: [],
  overrides: {},
  planEntries: [],
  dayPlans: {},
  studentDataLoading: false,
  _unsubscribers: [],

  setUser: (user) => set({ user }),
  setAuthLoading: (loading) => set({ authLoading: loading }),

  logout: () => {
    get().unsubscribeAll();
    revokeAccess();
    set({
      user: null,
      progress: {},
      notes: {},
      revisions: {},
      activity: [],
      customTopics: [],
      overrides: {},
      planEntries: [],
      dayPlans: {},
    });
  },

  loadSyllabus: async () => {
    if (get().syllabusTree.length > 0) return;
    set({ syllabusLoading: true, syllabusError: null });
    try {
      const raw = await loadSyllabusData();
      const tree = normalizeSyllabus(raw);
      const flat = flattenNodes(tree);
      set({ syllabusTree: tree, syllabusFlat: flat, syllabusLoading: false });
    } catch (err) {
      set({ syllabusError: String(err), syllabusLoading: false });
    }
  },

  loadStudentData: async (uid: string) => {
    set({ studentDataLoading: true });
    try {
      const [progress, notes, revisions, customTopics, overrides, planEntries, dayPlans] = await Promise.all([
        getAllProgress(uid),
        getAllNotes(uid),
        getAllRevisions(uid),
        getAllCustomTopics(uid),
        getAllOverrides(uid),
        getAllPlanEntries(uid),
        getAllDayPlans(uid),
      ]);
      set({ progress, notes, revisions, customTopics, overrides, planEntries, dayPlans, studentDataLoading: false });
    } catch {
      set({ studentDataLoading: false });
    }
  },

  subscribeToStudentData: (uid: string) => {
    get().unsubscribeAll();
    const unsubs: Unsubscribe[] = [];

    unsubs.push(subscribeProgress(uid, (progress) => set({ progress })));
    unsubs.push(subscribeActivity(uid, (activity) => set({ activity })));
    unsubs.push(subscribePlan(uid, (planEntries) => set({ planEntries })));
    unsubs.push(subscribeDayPlans(uid, (dayPlans) => set({ dayPlans })));

    set({ _unsubscribers: unsubs });
  },

  unsubscribeAll: () => {
    get()._unsubscribers.forEach(u => u());
    set({ _unsubscribers: [] });
  },

  updateItemStatus: async (itemId, status, itemTitle) => {
    const uid = get().user?.uid;
    if (!uid) return;
    const currentProgress = get().progress[itemId];
    const priority = currentProgress?.priority || 'medium';
    await updateProgress(uid, itemId, status, priority);
    set(state => ({
      progress: {
        ...state.progress,
        [itemId]: { itemId, status, priority, updatedAt: new Date().toISOString() }
      }
    }));
    await logActivity(uid, {
      type: status === 'completed' ? 'completed' : status === 'out_of_syllabus' ? 'excluded' : 'in_progress',
      itemId,
      itemTitle
    });
    await updateLastActive();
  },

  bulkUpdateStatus: async (node, status) => {
    const uid = get().user?.uid;
    if (!uid) return 0;
    const leaves = collectLeaves(node);
    if (leaves.length === 0) return 0;

    const currentProgress = get().progress;
    const now = new Date().toISOString();
    const items = leaves.map(leaf => ({
      itemId: leaf.id,
      priority: currentProgress[leaf.id]?.priority || ('medium' as Priority),
    }));

    await updateProgressBulk(uid, items, status);

    set(state => {
      const next = { ...state.progress };
      for (const item of items) {
        next[item.itemId] = { itemId: item.itemId, status, priority: item.priority, updatedAt: now };
      }
      return { progress: next };
    });

    await logActivity(uid, {
      type: status === 'completed' ? 'completed' : status === 'out_of_syllabus' ? 'excluded' : 'in_progress',
      itemId: node.id,
      itemTitle: `${node.displayTitle} (${leaves.length} topics)`,
    });
    await updateLastActive();
    return leaves.length;
  },

  updateItemPriority: async (itemId, priority) => {
    const uid = get().user?.uid;
    if (!uid) return;
    const currentProgress = get().progress[itemId];
    const status = currentProgress?.status || 'not_started';
    await updateProgress(uid, itemId, status, priority);
    set(state => ({
      progress: {
        ...state.progress,
        [itemId]: {
          ...(state.progress[itemId] || { itemId, status: 'not_started' as ItemStatus, updatedAt: null }),
          priority
        }
      }
    }));
  },

  saveNote: async (itemId, content) => {
    const uid = get().user?.uid;
    if (!uid) return;
    await updateNote(uid, itemId, content);
    set(state => ({
      notes: { ...state.notes, [itemId]: { itemId, content, updatedAt: new Date().toISOString() } }
    }));
    await logActivity(uid, { type: 'note_updated', itemId, itemTitle: itemId });
  },

  markRevised: async (itemId, itemTitle) => {
    const uid = get().user?.uid;
    if (!uid) return;
    await addRevision(uid, itemId);
    const current = get().revisions[itemId];
    const count = (current?.revisionCount || 0) + 1;
    set(state => ({
      revisions: {
        ...state.revisions,
        [itemId]: {
          itemId,
          revisionCount: count,
          lastRevisedAt: new Date().toISOString(),
          revisionDates: []
        }
      }
    }));
    await logActivity(uid, { type: 'revised', itemId, itemTitle });
  },

  addCustomTopic: async (topic) => {
    const uid = get().user?.uid;
    if (!uid) return;
    const id = await addCustomTopicService(uid, topic);
    set(state => ({
      customTopics: [...state.customTopics, { ...topic, id, createdAt: new Date().toISOString() }]
    }));
    await logActivity(uid, { type: 'custom_added', itemId: id, itemTitle: topic.title });
  },

  deleteCustomTopic: async (topicId) => {
    const uid = get().user?.uid;
    if (!uid) return;
    await deleteCustomTopicService(uid, topicId);
    set(state => ({ customTopics: state.customTopics.filter(t => t.id !== topicId) }));
  },

  renameItem: async (itemId, originalTitle, newTitle) => {
    const uid = get().user?.uid;
    if (!uid) return;
    await setOverride(uid, itemId, originalTitle, newTitle);
    set(state => ({
      overrides: {
        ...state.overrides,
        [itemId]: { itemId, originalTitle, newTitle, updatedAt: new Date().toISOString() }
      }
    }));
    await logActivity(uid, { type: 'renamed', itemId, itemTitle: newTitle });
  },

  restoreItemName: async (itemId) => {
    const uid = get().user?.uid;
    if (!uid) return;
    await removeOverride(uid, itemId);
    set(state => {
      const overrides = { ...state.overrides };
      delete overrides[itemId];
      return { overrides };
    });
  },

  addPlanEntry: async (input) => {
    const uid = get().user?.uid;
    if (!uid) return 'error';

    const customTitle = input.title.trim().toLowerCase();
    const duplicate = get().planEntries.some(entry => {
      if (entry.date !== input.date) return false;
      if (input.itemId) return entry.itemId === input.itemId;
      return !entry.itemId && entry.title.trim().toLowerCase() === customTitle;
    });
    if (duplicate) return 'duplicate';

    try {
      const entry = await createPlanEntryService(uid, input);
      set(state => ({
        planEntries: state.planEntries.some(item => item.id === entry.id)
          ? state.planEntries
          : sortPlanEntries([...state.planEntries, entry]),
      }));
      return 'ok';
    } catch (error) {
      console.error('Failed to add study plan item', error);
      return 'error';
    }
  },

  togglePlanEntry: async (entryId) => {
    const uid = get().user?.uid;
    if (!uid) return;
    const entry = get().planEntries.find(item => item.id === entryId);
    if (!entry) return;

    const status: PlanStatus = entry.status === 'done' ? 'planned' : 'done';
    try {
      await updatePlanEntryStatus(uid, entryId, status);
      set(state => ({
        planEntries: state.planEntries.map(item =>
          item.id === entryId
            ? { ...item, status, updatedAt: new Date().toISOString() }
            : item
        ),
      }));
    } catch (error) {
      console.error('Failed to update study plan item', error);
      throw new Error('Could not update the plan item.');
    }
  },

  movePlanEntry: async (entryId, date) => {
    const uid = get().user?.uid;
    if (!uid) return 'error';
    const entry = get().planEntries.find(item => item.id === entryId);
    if (!entry) return 'error';

    const duplicate = Boolean(entry.itemId) && get().planEntries.some(
      item => item.id !== entryId && item.date === date && item.itemId === entry.itemId
    );
    if (duplicate) return 'duplicate';

    try {
      await movePlanEntryService(uid, entryId, date);
      set(state => ({
        planEntries: sortPlanEntries(
          state.planEntries.map(item =>
            item.id === entryId
              ? { ...item, date, updatedAt: new Date().toISOString() }
              : item
          )
        ),
      }));
      return 'ok';
    } catch (error) {
      console.error('Failed to move study plan item', error);
      return 'error';
    }
  },

  removePlanEntry: async (entryId) => {
    const uid = get().user?.uid;
    if (!uid) return;
    try {
      await deletePlanEntryService(uid, entryId);
      set(state => ({
        planEntries: state.planEntries.filter(item => item.id !== entryId),
      }));
    } catch (error) {
      console.error('Failed to remove study plan item', error);
      throw new Error('Could not remove the plan item.');
    }
  },

  setDayPlan: async (date, patch) => {
    const uid = get().user?.uid;
    if (!uid) return;
    const current = get().dayPlans[date] || { date };
    const nextDay: DayPlan = { ...current, ...patch, date };
    const next = { ...get().dayPlans, [date]: nextDay };
    set({ dayPlans: next });
    try {
      await saveDayPlans(uid, next);
    } catch (error) {
      console.error('Failed to save study-time settings', error);
      throw new Error('Could not save study time.');
    }
  },

  getDisplayTitle: (node: SyllabusNode) => {
    const override = get().overrides[node.id];
    return override ? override.newTitle : node.displayTitle;
  },
}));
