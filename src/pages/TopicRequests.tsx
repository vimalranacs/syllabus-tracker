import { useEffect, useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Plus, Trash2, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { useStudyStore } from '../store/studyStore';
import { getActiveStudentId } from '../services/authService';
import {
  addTopicRequest,
  loadTopicRequests,
  removeTopicRequest,
  updateTopicRequestStatus,
  type TopicRequest,
} from '../utils/topicRequests';
import { EmptyState } from '../components/ui/EmptyState';

export default function TopicRequestsPage() {
  const { user } = useStudyStore();
  const uid = user?.uid || getActiveStudentId();
  const [requests, setRequests] = useState<TopicRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTopic, setNewTopic] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = loadTopicRequests(uid);
      if (!cancelled) {
        setRequests(list);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const pendingCount = requests.filter(r => r.status === 'pending').length;
  const addedCount = requests.filter(r => r.status === 'added').length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    addTopicRequest(uid, newTopic.trim());
    setNewTopic('');
    setRequests(loadTopicRequests(uid));
  };

  const handleRemove = (id: string) => {
    if (!window.confirm('Remove this topic request?')) return;
    removeTopicRequest(uid, id);
    setRequests(loadTopicRequests(uid));
  };

  const handleStatusChange = (id: string, status: 'added' | 'rejected') => {
    updateTopicRequestStatus(uid, id, status);
    setRequests(loadTopicRequests(uid));
  };

  const handleEditStart = (id: string, current: string) => {
    setEditingId(id);
    setEditValue(current);
  };

  const handleEditSave = () => {
    if (!editValue.trim()) return;
    // Replace request with updated name, keep status
    const reqs = loadTopicRequests(uid);
    const idx = reqs.findIndex(r => r.id === editingId);
    if (idx >= 0) {
      reqs[idx] = { ...reqs[idx], topicName: editValue.trim(), updatedAt: new Date().toISOString() };
      saveTopicRequestsLocal(uid, reqs);
    }
    setEditingId(null);
    setEditValue('');
    setRequests(loadTopicRequests(uid));
  };

  const handleEditCancel = () => {
    setEditingId(null);
    setEditValue('');
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-xs text-zinc-400">Loading topic requests…</div>
    );
  }

  return (
    <div className="stagger space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 tracking-tight">Topic Requests</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Suggest mock topics you'd like to see. We'll add them based on demand.
          </p>
        </div>
        <Link
          to="/mocks"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-teal-200 hover:text-teal-700"
        >
          <ArrowRight className="w-3.5 h-3.5" /> Back to Mocks
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            <Plus className="h-3.5 w-3.5 text-teal-600" /> Pending
          </div>
          <div className="text-lg font-extrabold tabular-nums text-zinc-900 mt-1">{pendingCount}</div>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Added
          </div>
          <div className="text-lg font-extrabold tabular-nums text-zinc-900 mt-1">{addedCount}</div>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            <XCircle className="h-3.5 w-3.5 text-rose-600" /> Rejected
          </div>
          <div className="text-lg font-extrabold tabular-nums text-zinc-900 mt-1">
            {requests.filter(r => r.status === 'rejected').length}
          </div>
        </div>
      </div>

      {/* Add new request */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-3">
        <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Type a topic name (e.g. 'Fundamental Rights – Article 21')"
            value={newTopic}
            onChange={e => setNewTopic(e.target.value)}
            className="flex-1 rounded-xl border border-zinc-200 bg-white pl-4 pr-4 py-2.5 text-sm text-zinc-800 transition-colors focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
          <button
            type="submit"
            disabled={!newTopic.trim()}
            className="rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:bg-zinc-200 disabled:text-zinc-400 hover:bg-teal-800"
          >
            Request
          </button>
        </form>
        {pendingCount > 0 && (
          <p className="text-[11px] text-zinc-500">
            Your pending requests will be reviewed and added as mocks when available.
          </p>
        )}
      </div>

      {/* Requests list */}
      {requests.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="No topic requests yet"
          description="Type a topic above to request a mock for it."
        />
      ) : (
        <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-zinc-50 px-5 py-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Your Requests ({requests.length})
            </span>
          </div>
          <div className="divide-y divide-zinc-50">
            {requests.map(req => {
              const isEditing = editingId === req.id;
              const statusColors: Record<string, string> = {
                pending: 'bg-amber-50 text-amber-700 border-amber-100',
                added: 'bg-emerald-50 text-emerald-700 border-emerald-100',
                rejected: 'bg-rose-50 text-rose-700 border-rose-100',
              };
              return (
                <div
                  key={req.id}
                  className="px-5 py-3.5 flex items-center justify-between group hover:bg-zinc-50/50"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {isEditing ? (
                      <input
                        autoFocus
                        value={editValue}
                        onChange={e => setEditValue(e.target.value)}
                        onBlur={handleEditSave}
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleEditSave();
                          if (e.key === 'Escape') handleEditCancel();
                        }}
                        className="flex-1 rounded-lg border border-teal-400 bg-white px-3 py-2 text-sm text-zinc-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <span className="text-sm font-medium text-zinc-800 truncate">
                          {req.topicName}
                        </span>
                        <span className="text-[10px] text-zinc-400 mt-0.5 block">
                          {new Date(req.requestedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border ${statusColors[req.status]}`}
                    >
                      {req.status}
                    </span>
                    {req.status === 'pending' && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleStatusChange(req.id, 'added')}
                          className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                          title="Mark as added"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleStatusChange(req.id, 'rejected')}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                          title="Mark as rejected"
                        >
                          <XCircle className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {isEditing ? (
                      <div className="flex gap-1">
                        <button
                          onClick={handleEditSave}
                          className="p-1.5 text-teal-600 hover:bg-teal-50 rounded-md transition-colors"
                          title="Save"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={handleEditCancel}
                          className="p-1.5 text-zinc-500 hover:bg-zinc-100 rounded-md transition-colors"
                          title="Cancel"
                        >
                          <XCircle className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleEditStart(req.id, req.topicName)}
                        className="p-1.5 text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 rounded-md transition-colors"
                        title="Edit"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      onClick={() => handleRemove(req.id)}
                      className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      title="Remove"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function saveTopicRequestsLocal(uid: string, requests: TopicRequest[]): void {
  try {
    localStorage.setItem(`mockTopicRequests_${uid}`, JSON.stringify(requests));
  } catch {
    /* noop */
  }
}
