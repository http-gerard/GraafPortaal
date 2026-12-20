import { useState, useEffect } from 'react';
import { supabase } from './lib/supabase';
import { getAccess } from './lib/access';
import { LoginScreen } from './components/auth/LoginScreen';
import { SetPasswordScreen } from './components/auth/SetPasswordScreen';
import { DatabaseProvider } from './contexts/DatabaseContext';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus } from 'lucide-react';
import { Button } from './components/UI';
import { Sidebar } from './components/Sidebar';
import { GlobalSearch, SearchKind } from './components/GlobalSearch';
import { MeetingActions } from './components/MeetingActions';
import { Dashboard } from './components/Dashboard';
import { Tasks } from './components/Tasks';
import { Clients } from './components/Clients';
import { Projects } from './components/Projects';
import { TeamMembers } from './components/TeamMembers';
import { ProjectDetails } from './components/ProjectDetails';
import { ClientPortal } from './components/ClientPortal';
import { TaskModal } from './components/TaskModal';
import { TicketOverview } from './components/TicketOverview';
import { Settings } from './components/Settings';
import { ClientDetails } from './components/ClientDetails';
import { Agenda } from './components/Agenda';
import { InternalHub } from './components/InternalHub';
import { BalanceTool } from './components/BalanceTool';
import { MonthlyProjects } from './components/MonthlyProjects';
import { BtwTool } from './components/BtwTool';
import OffertoolApp from './offertool/App';

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsPassword, setNeedsPassword] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes('type=invite') || window.location.hash.includes('type=recovery')) {
      setNeedsPassword(true);
    }

    let settled = false;
    const finishCheck = (sess: any) => {
      if (settled) return;
      settled = true;
      setSession(sess);
      setIsCheckingAuth(false);
    };

    const timeout = setTimeout(() => {
      finishCheck(null);
    }, 4000);

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        clearTimeout(timeout);
        finishCheck(session);
      })
      .catch(() => {
        clearTimeout(timeout);
        finishCheck(null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      clearTimeout(timeout);
      settled = true;
      setSession(session);
      setIsCheckingAuth(false);
    });

    return () => {
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  const [activeTab, setActiveTabState] = React.useState(() => {
    try {
      return sessionStorage.getItem('graaf_active_tab') || 'overview';
    } catch {
      return 'overview';
    }
  });
  const setActiveTab = React.useCallback((tab: string) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem('graaf_active_tab', tab);
    } catch {
      // ignore
    }
  }, []);
  // Teamleden kunnen met ?portal=<klant-id> het portaal van een klant bekijken
  const [previewClientId] = React.useState(() => new URLSearchParams(window.location.search).get('portal'));

  // Een klant zit altijd vast aan de eigen klantfiche; een link kan dat niet veranderen
  const access = getAccess(session?.user);
  const portalClientId = access?.role === 'client' ? access.clientId : previewClientId;
  const viewMode = portalClientId ? 'client' : 'agency';

  const userId = session?.user?.id;
  useEffect(() => {
    if (userId && portalClientId) setActiveTab('portal');
  }, [userId, portalClientId, setActiveTab]);

  // Na afmelden mag de volgende gebruiker niet op het scherm van de vorige terechtkomen
  const hadUser = React.useRef(false);
  useEffect(() => {
    if (userId) {
      hadUser.current = true;
      return;
    }
    if (!hadUser.current) return;
    hadUser.current = false;
    setActiveTab('overview');
    setSelectedProjectId(null);
    setSelectedClientId(null);
    try {
      Object.keys(sessionStorage).filter((key) => key.startsWith('graaf_')).forEach((key) => sessionStorage.removeItem(key));
    } catch {
      // ignore
    }
  }, [userId, setActiveTab]);

  const [isTaskModalOpen, setIsTaskModalOpen] = React.useState(false);
  const [selectedProjectId, setSelectedProjectId] = React.useState<string | null>(() => {
    try {
      return sessionStorage.getItem('graaf_selected_project_id');
    } catch {
      return null;
    }
  });
  const [selectedClientId, setSelectedClientId] = React.useState<string | null>(() => {
    try {
      return sessionStorage.getItem('graaf_selected_client_id');
    } catch {
      return null;
    }
  });

  // Een ander scherm begint bovenaan
  React.useEffect(() => {
    // Accolades zijn nodig: nieuwe browsers geven hier iets terug waar React op vastloopt
    window.scrollTo(0, 0);
  }, [activeTab, selectedProjectId, selectedClientId]);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Direct link to Quote Presentation
    if (params.get('quoteId') && params.get('view') === 'client') setActiveTab('offertes');
  }, []);

  const handleViewProject = (id: string) => {
    setSelectedProjectId(id);
    try {
      sessionStorage.setItem('graaf_selected_project_id', id);
    } catch {
      // ignore
    }
    setActiveTab('project-details');
  };

  const handleViewClient = (id: string) => {
    setSelectedClientId(id);
    try {
      sessionStorage.setItem('graaf_selected_client_id', id);
    } catch {
      // ignore
    }
    setActiveTab('client-details');
  };

  // Ticket of offerte die via de zoekbalk meteen moet openen
  const [openTicketId, setOpenTicketId] = React.useState<string | null>(null);
  const [openQuoteId, setOpenQuoteId] = React.useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);

  const handleSearchSelect = (kind: SearchKind, id: string) => {
    if (kind === 'client') return handleViewClient(id);
    if (kind === 'project') return handleViewProject(id);
    if (kind === 'ticket') {
      setOpenTicketId(id);
      setActiveTab('tickets');
    } else {
      setOpenQuoteId(id);
      setActiveTab('offertes');
    }
  };

  const handleNavigateToMonthly = () => {
    try {
      sessionStorage.setItem('graaf_intern_subtab', 'monthly');
    } catch {
      // ignore
    }
    setActiveTab('intern');
  };

  const renderView = () => {
    if (portalClientId) {
      switch (activeTab) {
        case 'projects':
        case 'project-details':
          return (
            <ProjectDetails 
              projectId={selectedProjectId || undefined} 
              clientId={portalClientId}
              onAddTask={() => setIsTaskModalOpen(true)}
              onNavigateToProject={handleViewProject}
              onNavigateToClient={() => setActiveTab('portal')}
              viewMode={viewMode}
            />
          );
        case 'settings':
          return <Settings viewMode={viewMode} />;
        default:
          return (
            <ClientPortal 
              clientId={portalClientId}
              onViewProject={handleViewProject} 
              onViewAllProjects={() => setActiveTab('projects')}
            />
          );
      }
    }

    switch (activeTab) {
      case 'overview':
        return (
          <Dashboard
            onViewProject={handleViewProject}
            onNavigate={setActiveTab}
            onAddTask={() => setIsTaskModalOpen(true)}
          />
        );
      case 'projects':
        return <Projects onViewProject={handleViewProject} />;
      case 'agenda':
        return <Agenda />;
      case 'offertes':
        return <OffertoolApp openQuoteId={openQuoteId} onQuoteOpened={() => setOpenQuoteId(null)} />;
      case 'project-details':
        return (
          <ProjectDetails 
            projectId={selectedProjectId || undefined} 
            onAddTask={() => setIsTaskModalOpen(true)}
            onNavigateToProject={handleViewProject}
            onNavigateToClient={handleViewClient}
            onNavigateToMonthly={handleNavigateToMonthly}
            viewMode={viewMode}
          />
        );
      case 'tasks':
        return <Tasks onNavigateToProject={handleViewProject} onNavigateToClient={handleViewClient} onAddTask={() => setIsTaskModalOpen(true)} onFromMeeting={() => setActiveTab('meeting-actions')} />;
      case 'meeting-actions':
        return <MeetingActions onBack={() => setActiveTab('tasks')} onOpenSettings={() => setActiveTab('settings')} />;
      case 'intern':
        return <InternalHub onNavigateToClient={handleViewClient} onNavigateToProject={handleViewProject} />;
      case 'tickets':
        return <TicketOverview openTicketId={openTicketId} onTicketOpened={() => setOpenTicketId(null)} />;
      case 'balance':
        return <InternalHub initialSubTab="balance" onNavigateToClient={handleViewClient} onNavigateToProject={handleViewProject} />;
      case 'btw':
        return <InternalHub initialSubTab="btw" onNavigateToClient={handleViewClient} onNavigateToProject={handleViewProject} />;
      case 'monthly':
        return <InternalHub initialSubTab="monthly" onNavigateToClient={handleViewClient} onNavigateToProject={handleViewProject} />;
      case 'client-details':
        return (
          <ClientDetails
            clientId={selectedClientId || undefined}
            onNavigateToProject={handleViewProject}
            onNavigateToMonthly={handleNavigateToMonthly}
          />
        );
      case 'team':
        return <Clients onViewClient={handleViewClient} />;

      case 'settings':
          return <Settings viewMode={viewMode} />;
      default:
        return (
          <Dashboard
            onViewProject={handleViewProject}
            onNavigate={setActiveTab}
            onAddTask={() => setIsTaskModalOpen(true)}
          />
        );
    }
  };

  
  // Special exception: Unauthenticated Prospect View for Quotes
  const isProspectQuoteView = new URLSearchParams(window.location.search).get('view') === 'client';

  if (isCheckingAuth && !isProspectQuoteView) {
    return <div className="min-h-screen bg-canvas flex items-center justify-center"><div className="w-8 h-8 border-4 border-ink border-t-transparent rounded-full animate-spin"></div></div>;
  }

  if (!session && !isProspectQuoteView) {
    return <LoginScreen onLoginSuccess={setSession} />;
  }

  // If this is a direct link to the quote presentation, bypass the entire App layout
  if (isProspectQuoteView) {
    return <OffertoolApp />;
  }

  if (needsPassword && session) {
    return <SetPasswordScreen onComplete={() => setNeedsPassword(false)} />;
  }

  if (!access) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-panel rounded-card border border-line p-6 text-center space-y-4">
          <img src="/logo.png" alt="Studio Graaf" className="h-6 mx-auto object-contain" />
          <h1 className="text-base font-semibold text-ink">Dit account heeft nog geen toegang</h1>
          <p className="text-sm text-ink-muted">
            Neem contact op met Studio Graaf. Kreeg je net toegang, meld je dan af en opnieuw aan.
          </p>
          <Button onClick={() => supabase.auth.signOut()}>Afmelden</Button>
        </div>
      </div>
    );
  }

  return (
    <DatabaseProvider>
      <div className="min-h-screen bg-panel font-body text-ink lg:flex">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} viewMode={viewMode} onSearch={viewMode === 'agency' ? () => setIsSearchOpen(true) : undefined} />
      {viewMode === 'agency' && <GlobalSearch open={isSearchOpen} onOpenChange={setIsSearchOpen} onSelect={handleSearchSelect} />}

      <main className="flex min-h-screen min-w-0 flex-1 flex-col">
        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8 lg:py-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${viewMode}-${activeTab}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {renderView()}
            </motion.div>
          </AnimatePresence>
        </div>
    
      </main>

      <TaskModal isOpen={isTaskModalOpen} onClose={() => setIsTaskModalOpen(false)} />
      </div>
    </DatabaseProvider>
  );
}

