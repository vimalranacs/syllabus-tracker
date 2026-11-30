import { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStudyStore } from '../store/studyStore';
import { findNodeById, findNodePath } from '../data/syllabusNormalizer';
import { Breadcrumbs } from '../components/navigation/Breadcrumbs';
import { SyllabusNavigator } from '../components/syllabus/SyllabusNavigator';

export default function StagePage() {
  const { stageId } = useParams();
  const navigate = useNavigate();
  const { syllabusTree } = useStudyStore();

  const stageNode = useMemo(() => {
    if (!stageId) return null;
    return findNodeById(syllabusTree, stageId);
  }, [syllabusTree, stageId]);

  const breadcrumbItems = useMemo(() => {
    if (!stageId) return [];
    const chain = findNodePath(syllabusTree, stageId) || [];
    return chain.map((node, index) => ({
      label: node.displayTitle,
      path: index === chain.length - 1 ? undefined : '/stage/' + node.id,
    }));
  }, [syllabusTree, stageId]);

  if (!stageNode) {
    return (
      <div className="py-20 text-center space-y-3">
        <p className="text-sm text-zinc-400">Exam stage not found.</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="text-xs font-semibold text-pink-600 hover:underline"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <Breadcrumbs items={breadcrumbItems} />
      <SyllabusNavigator key={stageNode.id} root={stageNode} />
    </div>
  );
}
