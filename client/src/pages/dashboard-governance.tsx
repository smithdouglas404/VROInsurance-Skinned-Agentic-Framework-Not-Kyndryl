import { useEffect } from 'react';
import { usePageContext } from '@/contexts/PageContext';
import { AgentSidebar } from '@/components/AgentSidebar';
import RiskCenter from './RiskCenter';

export default function GovernanceDashboard() {
  const { setPageContext } = usePageContext();

  useEffect(() => {
    setPageContext({
      pageType: 'tool',
      entityId: 'governance-and-risk',
      entityName: 'Governance and Risk',
      breadcrumb: ['Dashboard', 'Governance and Risk'],
    });
  }, [setPageContext]);

  return (
    <div className="min-h-screen flex bg-slate-50">
      <AgentSidebar />
      <div className="flex-1 min-w-0">
        <RiskCenter />
      </div>
    </div>
  );
}
