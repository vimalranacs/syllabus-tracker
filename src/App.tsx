import { useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useStudyStore } from './store/studyStore';
import { ensureUserDoc, subscribeAuth } from './services/authService';
import { isFirebaseConfigured, isLocalMode } from './lib/firebase';
import { AppLayout } from './components/layout/AppLayout';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import SyllabusNodePage from './pages/SyllabusNode';
import TopicDetail from './pages/TopicDetail';
import SearchPage from './pages/SearchPage';
import RevisionPage from './pages/RevisionPage';
import ProgressPage from './pages/ProgressPage';
import StagePage from './pages/StagePage';
import ManageSyllabus from './pages/ManageSyllabus';
import ImportExport from './pages/ImportExport';
import Settings from './pages/Settings';
import AdminDashboard from './pages/AdminDashboard';
import MocksPage from './pages/MocksPage';
import MockRunnerPage from './pages/MockRunnerPage';
import MockResultPage from './pages/MockResultPage';
import MockHistoryPage from './pages/MockHistoryPage';

function App() {
  const {
    setUser,
    setAuthLoading,
    loadSyllabus,
    loadStudentData,
    subscribeToStudentData,
    unsubscribeAll,
  } = useStudyStore();
  const lastUidRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeAuth = () => {};

    // A fresh subscription starts a fresh session. Without this, React
    // StrictMode's mount/cleanup/mount cycle would skip the second load.
    lastUidRef.current = null;

    unsubscribeAuth = subscribeAuth(profile => {
      if (cancelled) return;

      if (!profile) {
        lastUidRef.current = null;
        unsubscribeAll();
        setUser(null);
        setAuthLoading(false);
        return;
      }

      if (lastUidRef.current === profile.uid) return;
      lastUidRef.current = profile.uid;
      unsubscribeAll();
      setUser(profile);

      void (async () => {
        try {
          await ensureUserDoc(profile);
        } catch {
          // Profile metadata is non-critical; data access still uses the UID.
        }

        await loadSyllabus();
        await loadStudentData(profile.uid);
        if (!cancelled) {
          subscribeToStudentData(profile.uid);
        }
        if (!cancelled) setAuthLoading(false);
      })();
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      unsubscribeAll();
    };
  }, [
    setUser,
    setAuthLoading,
    loadSyllabus,
    loadStudentData,
    subscribeToStudentData,
    unsubscribeAll,
  ]);

  if (!isFirebaseConfigured && !isLocalMode) {
    return <ConfigMissing />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/stage/:stageId" element={<StagePage />} />
          <Route path="/prelims" element={<PrelimsShortcut />} />
          <Route path="/mains" element={<MainsShortcut />} />
          <Route path="/node/:nodeId" element={<SyllabusNodePage />} />
          <Route path="/topic/:topicId" element={<TopicDetail />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/revision" element={<RevisionPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/mocks" element={<MocksPage />} />
          <Route path="/mocks/:mockId" element={<MockRunnerPage />} />
          <Route path="/mocks/:mockId/result/:attemptId" element={<MockResultPage />} />
          <Route path="/mock-history" element={<MockHistoryPage />} />
          <Route path="/manage" element={<ManageSyllabus />} />
          <Route path="/import-export" element={<ImportExport />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/insights" element={<AdminDashboard />} />
          <Route path="/insights/mocks" element={<AdminDashboard initialTab="mocks" />} />
          <Route path="/admin" element={<Navigate to="/insights" replace />} />
          <Route path="/admin/mocks" element={<Navigate to="/insights/mocks" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

function ConfigMissing() {
  return (
    <div className="min-h-screen bg-[#faf8f9] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-6 text-center space-y-2">
        <h1 className="text-lg font-bold text-zinc-900">The application is not configured</h1>
        <p className="text-xs text-zinc-500 leading-relaxed">
          Add the required <code className="font-mono">VITE_FIREBASE_*</code> environment
          variables in Netlify, then start a new build.
        </p>
      </div>
    </div>
  );
}

function PrelimsShortcut() {
  const { syllabusTree } = useStudyStore();
  const prelimsNode = syllabusTree.find(n => n.title.toLowerCase().includes('prelim'));
  if (prelimsNode) {
    return <Navigate to={'/stage/' + prelimsNode.id} replace />;
  }
  return <Navigate to="/dashboard" replace />;
}

function MainsShortcut() {
  const { syllabusTree } = useStudyStore();
  const mainsNode = syllabusTree.find(n => n.title.toLowerCase().includes('main'));
  if (mainsNode) {
    return <Navigate to={'/stage/' + mainsNode.id} replace />;
  }
  return <Navigate to="/dashboard" replace />;
}

export default App;
