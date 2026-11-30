import { useEffect, useMemo } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { useStudyStore } from '../store/studyStore';
import { findNodeById, findNodePath } from '../data/syllabusNormalizer';
import { Breadcrumbs } from '../components/navigation/Breadcrumbs';
import { SyllabusNavigator } from '../components/syllabus/SyllabusNavigator';

export default function SyllabusNodePage() {
  const { nodeId } = useParams();
  const navigate = useNavigate();
  const { syllabusTree } = useStudyStore();

  // Scroll only when the focused root changes — never on expand/collapse.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [nodeId]);

  const node = useMemo(() => {
    if (!nodeId) return null;
    return findNodeById(syllabusTree, nodeId);
  }, [syllabusTree, nodeId]);

  const breadcrumbItems = useMemo(() => {
    if (!nodeId) return [];
    const chain = findNodePath(syllabusTree, nodeId) || [];
    return chain.map((item, index) => {
      const isLast = index === chain.length - 1;
      return {
        label: item.displayTitle,
        path: isLast
          ? undefined
          : item.depth === 0
            ? '/stage/' + item.id
            : '/node/' + item.id,
      };
    });
  }, [syllabusTree, nodeId]);

  if (!node) {
    return (
      <div className="py-20 text-center space-y-3">
        <p className="text-sm text-zinc-400">Section or topic not found.</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="text-xs font-semibold text-pink-600 hover:underline"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  // Single leaf → detail view.
  if (node.isLeaf && node.children.length === 0) {
    return <Navigate to={'/topic/' + node.id} replace />;
  }

  // A lone branch is a pass-through level (e.g. "X Topics"): skip straight to it
  // so the user never lands on a page that only holds one card.
  if (node.children.length === 1 && node.children[0].children.length > 0) {
    return <Navigate to={'/node/' + node.children[0].id} replace />;
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <Breadcrumbs items={breadcrumbItems} />
      <SyllabusNavigator key={node.id} root={node} />
    </div>
  );
}
