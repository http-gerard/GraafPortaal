import { formatDay, MONEY } from '../utils/format';
import React, { useState, useEffect } from 'react';
import { fetchLiveAnalytics } from '../services/telemetryService';
import { formatSignedAt } from '../utils/signature';
import { formatViewedAt } from '../utils/viewedAt';
import { QuoteData } from '../types';
import { Activity, Clock, CheckCircle, Mail, Eye, PenTool, Receipt, Smartphone, Users, Zap, Timer, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ActivityViewProps {
  quote: QuoteData;
}

export const ActivityView: React.FC<ActivityViewProps> = ({ quote }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!quote) return <div className="p-6 text-center text-ink-muted">Geen offerte geselecteerd</div>;

  const events = [];

  if (quote.createdAt) {
    events.push({
      id: 'created',
      timestamp: formatDay(quote.createdAt),
      action: 'Offerte aangemaakt',
      icon: <PenTool className="w-4 h-4" />,
      color: 'bg-hover text-ink-muted'
    });
  }

  if (quote.sentAt) {
    events.push({
      id: 'sent',
      timestamp: formatSignedAt(quote.sentAt),
      action: quote.sentTo ? `Offerte gemaild naar ${quote.sentTo}` : 'Offerte gemaild naar de klant',
      icon: <Mail className="w-4 h-4" />,
      color: 'bg-info-soft text-info'
    });
  }

  // Analytics combined event
  

  // Signed
  if (quote.digitalSignature) {
    events.push({
      id: 'signed',
      timestamp: formatSignedAt(quote.digitalSignature.signedAt),
      action: `Digitaal ondertekend door ${quote.digitalSignature.signedBy}`,
      icon: <CheckCircle className="w-4 h-4" />,
      color: 'bg-success-soft text-success'
    });
  }

  // Invoices
  if (quote.invoices && Array.isArray(quote.invoices)) {
    quote.invoices.forEach(inv => {
      events.push({
        id: inv.id,
        timestamp: formatDay(inv.createdAt) || 'Datum onbekend',
        action: `Factuur ${inv.invoiceNumber || 'Onbekend'} aangemaakt${inv.percentage ? ` (${inv.percentage}%)` : ''}`,
        details: `Bedrag: €${(inv.amountInclVat || 0).toLocaleString('nl-BE', MONEY)}`,
        icon: <Receipt className="w-4 h-4" />,
        color: 'bg-warning-soft text-warning'
      });
    });
  }

  const [liveAnalytics, setLiveAnalytics] = useState<any>(quote.analytics);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const data = await fetchLiveAnalytics(quote.id);
        if (mounted && data) setLiveAnalytics(data);
      } catch (e) {
        console.error(e);
      }
    };
    load();
    const interval = setInterval(load, 5000); // Poll every 5s
    return () => { mounted = false; clearInterval(interval); };
  }, [quote.id]);

  if (liveAnalytics) {
    events.push({
      id: 'live-analytics-1',
      timestamp: formatViewedAt(
        liveAnalytics.lastViewedAtMs || liveAnalytics.events?.[0]?.createdAtMs,
        liveAnalytics.lastViewedAt || 'Recente activiteit'
      ),
      action: `Kijkgedrag & Engagement (Totaal: ${liveAnalytics.totalViews} weergaven)`,
      icon: <Eye className="w-4 h-4" />,
      color: 'bg-white text-ink border-ink',
      isExpandable: true,
      analyticsData: liveAnalytics
    });
  }

  const displayEvents = events.reverse();

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6 animate-in fade-in">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div>
          <h2 className="text-base font-semibold text-ink flex items-center gap-2">
            <Activity className="text-ink w-5 h-5" />
            Activiteiten Tijdlijn
          </h2>
          <p className="text-sm text-ink-muted mt-1">Volg de volledige levenscyclus van offerte {quote.quoteNumber}</p>
        </div>
      </div>

      <div className="relative border-l-2 border-line ml-4 space-y-6 pb-8 pt-4">
        {displayEvents.map((event) => (
          <div key={event.id} className="relative pl-8">
            <div className={cn(
              "absolute -left-4 top-0 w-8 h-8 rounded-full border-4 border-white flex items-center justify-center shrink-0",
              event.color
            )}>
              {event.icon}
            </div>
            
            <div 
              className={cn(
                "bg-white border border-line rounded-control transition-colors overflow-hidden",
                event.isExpandable ? "cursor-pointer hover:border-line-strong" : ""
              )}
              onClick={() => {
                if (event.isExpandable) {
                  setExpandedId(expandedId === event.id ? null : event.id);
                }
              }}
            >
              <div className="p-4 flex items-start justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-ink">{event.action}</h4>
                  {event.details && (
                    <p className="text-xs text-ink-muted mt-1">{event.details}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-subtle bg-canvas px-2 py-1 rounded-md shrink-0">
                    <Clock className="w-3 h-3" />
                    {event.timestamp}
                  </div>
                  {event.isExpandable && (
                    <ChevronDown className={cn("w-4 h-4 text-ink-subtle transition-transform", expandedId === event.id ? "rotate-180" : "")} />
                  )}
                </div>
              </div>

              {/* Expanded Content for Analytics */}
              {event.isExpandable && expandedId === event.id && event.analyticsData && (
                <div className="border-t border-line p-5 bg-canvas space-y-6">
                  
                  {/* Top KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-white border border-line rounded-control p-3">
                      <div className="flex items-center gap-1.5 text-ink-muted mb-1.5">
                        <Eye className="w-3.5 h-3.5" />
                        <span className="text-xs font-semibold">Weergaven</span>
                      </div>
                      <p className="text-base font-semibold text-ink">{event.analyticsData.totalViews}</p>
                    </div>
                    <div className="bg-white border border-line rounded-control p-3">
                      <div className="flex items-center gap-1.5 text-ink-muted mb-1.5">
                        <Users className="w-3.5 h-3.5" />
                        <span className="text-xs font-semibold">Apparaten</span>
                      </div>
                      <p className="text-base font-semibold text-ink">{event.analyticsData.uniqueDevices}</p>
                    </div>
                    <div className="bg-white border border-line rounded-control p-3">
                      <div className="flex items-center gap-1.5 text-ink-muted mb-1.5">
                        <Timer className="w-3.5 h-3.5" />
                        <span className="text-xs font-semibold">Totale Tijd</span>
                      </div>
                      <p className="text-base font-semibold text-ink">{event.analyticsData.totalTimeMinutes}m</p>
                    </div>
                    <div className="bg-white border border-line-strong bg-hover rounded-control p-3">
                      <div className="flex items-center gap-1.5 text-ink mb-1.5">
                        <Zap className="w-3.5 h-3.5" />
                        <span className="text-xs font-semibold">Engagement</span>
                      </div>
                      <p className="text-base font-semibold text-ink">{event.analyticsData.engagementScore}/100</p>
                    </div>
                  </div>

                  {/* Attention per section */}
                  {event.analyticsData.sections && Array.isArray(event.analyticsData.sections) && (
                    <div className="bg-white border border-line rounded-card p-4">
                      <h3 className="text-xs font-semibold text-ink mb-3">Aandacht per onderdeel</h3>
                      <div className="space-y-3">
                        {event.analyticsData.sections.map((section: any) => (
                          <div key={section.sectionId}>
                            <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                              <span className="text-ink-muted">{section.name}</span>
                              <span className="text-ink-muted">{section.timeSpentMinutes} min ({section.percentage}%)</span>
                            </div>
                            <div className="w-full h-1.5 bg-hover rounded-full overflow-hidden">
                              <div 
                                className={cn(
                                  "h-full rounded-full transition-all",
                                  section.interestLevel === 'high' ? 'bg-ink' : 
                                  section.interestLevel === 'medium' ? 'bg-ink/60' : 'bg-line-strong'
                                )}
                                style={{ width: `${section.percentage}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Individual Sessions / Events */}
                  {event.analyticsData.events && Array.isArray(event.analyticsData.events) && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-ink mb-2 mt-4">Afzonderlijke sessies</h3>
                      {event.analyticsData.events.map((evt: any) => (
                        <div key={evt.id} className="flex items-start gap-3 bg-white p-3 rounded-control border border-line">
                          <div className="mt-0.5 w-6 h-6 rounded-md bg-hover text-ink-muted flex items-center justify-center shrink-0">
                            {evt.icon === 'Smartphone' ? <Smartphone className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </div>
                          <div>
                            <div className="flex items-center justify-between gap-4 mb-0.5">
                              <h5 className="text-xs font-semibold text-ink">{evt.action}</h5>
                              <span className="text-xs font-semibold text-ink-subtle">{formatViewedAt(evt.createdAtMs, evt.timestamp)}</span>
                            </div>
                            <p className="text-xs text-ink-muted">{evt.device} • {evt.location}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                </div>
              )}
            </div>
          </div>
        ))}

        {displayEvents.length === 0 && (
          <div className="pl-8 text-sm text-ink-muted">Nog geen activiteiten geregistreerd voor deze offerte.</div>
        )}
      </div>
    </div>
  );
};
