import * as React from 'react';
import { BookOpen, CalendarDays, Scale, Calculator, Repeat } from 'lucide-react';
import { SharedNotes } from './SharedNotes';
import { LeaveCalendar } from './LeaveCalendar';
import { BalanceTool } from './BalanceTool';
import { BtwTool } from './BtwTool';
import { MonthlyProjects } from './MonthlyProjects';

type InternalSubTab = 'monthly' | 'notes' | 'leave' | 'balance' | 'btw';

interface InternalHubProps {
  initialSubTab?: InternalSubTab;
  onNavigateToClient?: (id: string) => void;
  onNavigateToProject?: (id: string) => void;
}

export const InternalHub: React.FC<InternalHubProps> = ({
  initialSubTab,
  onNavigateToClient,
  onNavigateToProject,
}) => {
  const [subTab, setSubTabState] = React.useState<InternalSubTab>(() => {
    if (initialSubTab) return initialSubTab;
    try {
      const saved = sessionStorage.getItem('graaf_intern_subtab') as InternalSubTab | null;
      if (saved && ['monthly', 'notes', 'leave', 'balance', 'btw'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'monthly';
  });

  React.useEffect(() => {
    if (initialSubTab) setSubTabState(initialSubTab);
  }, [initialSubTab]);

  const setSubTab = (tab: InternalSubTab) => {
    setSubTabState(tab);
    try {
      sessionStorage.setItem('graaf_intern_subtab', tab);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-2 rounded-card border border-line">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSubTab('monthly')}
            className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'monthly' ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-selected'
            }`}
          >
            <Repeat size={16} />
            <span>Maandelijks</span>
          </button>

          <button
            onClick={() => setSubTab('notes')}
            className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'notes' ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-selected'
            }`}
          >
            <BookOpen size={16} />
            <span>Gedeelde Notities</span>
          </button>

          <button
            onClick={() => setSubTab('leave')}
            className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'leave' ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-selected'
            }`}
          >
            <CalendarDays size={16} />
            <span>Verlof & ziekte</span>
          </button>

          <button
            onClick={() => setSubTab('balance')}
            className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'balance' ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-selected'
            }`}
          >
            <Scale size={16} />
            <span>Balans</span>
          </button>

          <button
            onClick={() => setSubTab('btw')}
            className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'btw' ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-selected'
            }`}
          >
            <Calculator size={16} />
            <span>BTW Kwartaalcheck</span>
          </button>
        </div>
      </div>

      {subTab === 'monthly' && (
        <MonthlyProjects
          onNavigateToClient={onNavigateToClient}
          onNavigateToProject={onNavigateToProject}
        />
      )}

      {subTab === 'notes' && <SharedNotes />}

      {subTab === 'leave' && <LeaveCalendar />}

      {subTab === 'balance' && <BalanceTool />}

      {subTab === 'btw' && <BtwTool />}
    </div>
  );
};
