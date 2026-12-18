import React, { useEffect, useState } from 'react';
import { ProjectModal, ProjectMonthlyConfig, ProjectTemplateConfig } from '../../components/ProjectModal';
import { useDatabase } from '../../contexts/DatabaseContext';
import { fetchPortalState } from '../../lib/portalApi';
import { finishProjectSetup } from '../../lib/projectSetup';
import { Project } from '../../types';
import { QuoteData } from '../types';

interface StartProjectPanelProps {
  quote: QuoteData;
  onClose: () => void;
  onStarted: (quote: QuoteData, message: string) => void;
}

const normalize = (name: string) =>
  name.toLowerCase().replace(/\b(bv|bvba|nv|vof|commv|cv|vzw)\b/g, '').replace(/[^a-z0-9]/g, '');

/** Zijpaneel om een project te starten vanuit een getekende offerte. Er wordt pas iets aangemaakt bij opslaan. */
export const StartProjectPanel: React.FC<StartProjectPanelProps> = ({ quote, onClose, onStarted }) => {
  const { clients, refreshData } = useDatabase();
  const [hasRetainer, setHasRetainer] = useState(false);

  useEffect(() => {
    fetchPortalState()
      .then((s) => setHasRetainer((s.monthlyProjects || []).some((mp) => mp.quoteId === quote.id)))
      .catch(() => {});
  }, [quote.id]);

  const companyName = (quote.client?.companyName || '').trim();
  const match = clients.find((c) => normalize(c.name) === normalize(companyName));

  const handleSave = async (
    p: Project,
    monthly?: ProjectMonthlyConfig,
    template?: ProjectTemplateConfig,
    useQuotePhases?: boolean
  ) => {
    try {
      const res = await fetch(`/api/quotes/${encodeURIComponent(quote.id)}/launch-project`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: {
            name: p.name,
            description: p.description,
            clientId: clients.find((c) => c.name === p.client)?.id,
            status: p.status,
            category: p.category,
            phase: p.phase,
            deadline: p.deadline,
            useQuotePhases,
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        alert(data?.error || 'Kon het project niet starten. Probeer het opnieuw.');
        return false;
      }

      const failed = await finishProjectSetup(
        {
          id: data.projectId,
          name: p.name,
          clientId: data.clientId,
          clientName: p.client,
          quoteId: quote.id,
          quoteNumber: quote.quoteNumber,
        },
        monthly,
        template
      );
      if (!data.depositTaskCreated) failed.unshift('de taak voor de voorschotfactuur');
      if (failed.length) alert(`Het project is aangemaakt, maar dit is niet gelukt: ${failed.join(', ')}. Vul dit zelf aan.`);

      onStarted(data.quote, `Project "${p.name}" gestart${data.clientCreated ? ' en klant toegevoegd' : ''}.`);
      await refreshData();
      return true;
    } catch (e) {
      console.error(e);
      alert('Kon de server niet bereiken. Kijk bij Projecten of het project al bestaat en probeer het anders opnieuw.');
      return false;
    }
  };

  return (
    <ProjectModal
      isOpen
      onClose={onClose}
      onSave={handleSave}
      fromQuote={{
        label: [quote.quoteNumber, quote.projectName].filter(Boolean).join(' · '),
        client: match?.name || companyName,
        isNewClient: !match && Boolean(companyName),
        hasPhases: Boolean(quote.timelinePhases?.length),
        hasRetainer,
      }}
    />
  );
};
