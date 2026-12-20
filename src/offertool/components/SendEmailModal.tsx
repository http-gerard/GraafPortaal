import React, { useState } from 'react';
import { Mail, Send, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { QuoteData } from '../types';
import { supabase } from '../../lib/supabase';
import {
  DEFAULT_QUOTE_BODY,
  DEFAULT_QUOTE_SUBJECT,
  DEFAULT_SIGNATURES,
  fillTemplate,
  getSignatures,
  MailSignature,
  renderMail,
  renderSignature,
} from '../../lib/emailTemplate';

const LINK_PLACEHOLDER = '[Klantportaal Link]';

interface SendEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  quote: QuoteData;
  onShowToast?: (msg: string) => void;
  onSent?: (to: string) => void;
}

export const SendEmailModal: React.FC<SendEmailModalProps> = ({ isOpen, onClose, quote, onShowToast, onSent }) => {
  const [to, setTo] = useState(quote.client?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [shareMode, setShareMode] = useState<'both' | 'presentation' | 'formal'>('both');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [signatures, setSignatures] = useState<MailSignature[]>(DEFAULT_SIGNATURES);
  const [signatureIdx, setSignatureIdx] = useState(0);

  const fill = (text: string, contactName = quote.client?.contactPerson) =>
    fillTemplate(text, {
      klantnaam: contactName || 'klant',
      bedrijfsnaam: quote.client?.companyName || 'klant',
      offerte_nummer: quote.quoteNumber || '',
      portaal_link: LINK_PLACEHOLDER,
    });

  // Sjabloon en handtekening ophalen zodra het venster opengaat
  React.useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setTo(quote.client?.email || '');
    setSubject(fill(DEFAULT_QUOTE_SUBJECT));
    setMessage(fill(DEFAULT_QUOTE_BODY));
    setSuccess(false);
    setError('');

    // Geen adres of naam op de offerte? Dan die van de klant in het portaal
    const findContact = async () => {
      if ((quote.client?.email && quote.client?.contactPerson) || !quote.client?.companyName) return null;
      const { data } = await supabase
        .from('client_contacts')
        .select('name, email, clients!inner(name)')
        .ilike('clients.name', quote.client.companyName)
        .not('email', 'is', null)
        .neq('email', '')
        .order('created_at');
      const list = data || [];
      return list.find((c) => c.email.toLowerCase() === quote.client?.email?.toLowerCase()) || (quote.client?.email ? null : list[0]) || null;
    };

    Promise.all([
      fetch('/api/settings').then((r) => r.json()).catch(() => ({})),
      findContact().catch(() => null),
    ])
      .then(([{ settings }, contact]) => {
        if (cancelled) return;
        const name = quote.client?.contactPerson || contact?.name;
        if (contact?.email) setTo((current) => current || contact.email);
        setMessage(fill(DEFAULT_QUOTE_BODY, name));
        const list = getSignatures(settings);
        setSignatures(list);
        const own = list.findIndex((s) => s.email === quote.salesRepresentative?.email);
        setSignatureIdx(Math.max(0, own));
        const template = settings?.graaf_email_templates?.quote_invite;
        // Het oude standaardonderwerp is vervangen; alleen een zelf gekozen onderwerp telt
        if (template?.subject && !template.subject.startsWith('Jouw Offerte van Studio Graaf is klaar')) setSubject(fill(template.subject, name));
        if (template?.body) setMessage(fill(template.body, name));
      })
      .catch(console.error);

    return () => {
      cancelled = true;
    };
    // Enkel bij openen: een offerte die op de achtergrond ververst, mag je tekst niet wissen
  }, [isOpen, quote.id]);

  const handleSend = async () => {
    setIsSending(true);
    setError('');
    try {
      const modeParam = shareMode === 'both' ? '' : `&mode=${shareMode}`;
      const portalLink = `${window.location.origin}${window.location.pathname}?quoteId=${quote.id}&view=client${modeParam}`;
      const response = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          subject,
          replyTo: signatures[signatureIdx]?.email,
          htmlBody: renderMail({
            message: message.includes(LINK_PLACEHOLDER) ? message.replace(LINK_PLACEHOLDER, portalLink) : `${message}\n${portalLink}`,
            signature: signatures[signatureIdx],
            buttonLabel: shareMode === 'presentation' ? 'Bekijk de presentatie' : 'Bekijk de offerte',
          })
        })
      });

      const data = await response.json();
      if (data.success) {
        setSuccess(true);
        onSent?.(to);
        if (onShowToast) onShowToast('E-mail succesvol verzonden!');
        setTimeout(() => {
          onClose();
        }, 2000);
      } else {
        setError(data.error || 'Er is een fout opgetreden bij het verzenden.');
      }
    } catch (err: any) {
      setError(err.message || 'Kon de server niet bereiken.');
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/50" onClick={onClose} />
      
      <div className="relative w-full max-w-2xl bg-white rounded-card shadow-overlay flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-line bg-hover rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-control bg-ink text-white flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink leading-tight">E-mail Klantportaal</h2>
              <p className="text-xs font-semibold text-ink-muted">Verstuur een beveiligde link naar {quote.client?.companyName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-ink-subtle hover:text-ink-muted bg-white rounded-control transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {success ? (
            <div className="flex flex-col items-center justify-center py-10 space-y-4">
              <div className="w-16 h-16 bg-success-soft rounded-full flex items-center justify-center text-success">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-base font-semibold text-ink">E-mail verstuurd!</h3>
              <p className="text-sm font-medium text-ink-muted text-center">De e-mail met de portaallink is succesvol naar {to} verzonden.</p>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-4 bg-danger-soft text-danger rounded-card text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}
              
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-subtle ml-1">Wat meesturen via de link?</label>
                {quote.customPresentation && (
                  <p className="text-xs text-ink-muted ml-1">Presentatie: je eigen bestand {quote.customPresentation.fileName}</p>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'both', label: 'Allebei' },
                    { id: 'presentation', label: 'Alleen Presentatie' },
                    { id: 'formal', label: 'Alleen Offerte' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setShareMode(opt.id)}
                      className={`min-h-11 py-1.5 sm:min-h-9 px-3.5 rounded-control text-sm font-medium border transition-colors cursor-pointer ${
                        shareMode === opt.id
                          ? 'bg-ink text-white border-ink'
                          : 'bg-canvas text-ink-muted border-line hover:bg-selected'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-subtle ml-1">Aan (Ontvanger)</label>
                <input 
                  type="email" 
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                />
              </div>
              
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-subtle ml-1">Onderwerp</label>
                <input 
                  type="text" 
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                />
              </div>

              <div className="space-y-1.5 flex-1">
                <label className="text-xs font-semibold text-ink-subtle ml-1">Bericht</label>
                <textarea 
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={8}
                  className="w-full p-4 rounded-control text-sm text-ink resize-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
                <p className="text-xs text-ink-subtle ml-1">{LINK_PLACEHOLDER} wordt in de mail een knop naar de offerte.</p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="mail-signature" className="text-xs font-semibold text-ink-subtle ml-1">Handtekening</label>
                <select
                  id="mail-signature"
                  value={signatureIdx}
                  onChange={(e) => setSignatureIdx(Number(e.target.value))}
                  className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  {signatures.map((s, i) => <option key={s.email || i} value={i}>{s.name}</option>)}
                </select>
                {signatures[signatureIdx] && (
                  <div
                    className="px-4 pb-4 rounded-card border border-line bg-white overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: renderSignature(signatures[signatureIdx]) }}
                  />
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!success && (
          <div className="p-6 border-t border-line bg-canvas rounded-b-2xl flex items-center justify-end gap-3">
            <button onClick={onClose} className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-ink-muted hover:bg-line-strong transition-colors">
              Annuleren
            </button>
            <button 
              onClick={handleSend}
              disabled={isSending || !to}
              className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-ink text-white hover:bg-ink/85 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSending ? (
                <>Verzenden...</>
              ) : (
                <>
                  Verzenden <Send className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
