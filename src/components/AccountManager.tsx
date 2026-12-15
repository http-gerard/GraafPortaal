import * as React from 'react';
import {
  KeyRound,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  Check,
  Trash2,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { Card, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';

interface AuthAccount {
  id: string;
  email: string;
  name: string;
  role: 'agency' | 'client';
  clientId?: string | null;
  confirmed: boolean;
  lastSignIn?: string | null;
}

export const AccountManager: React.FC = () => {
  const { clients } = useDatabase();
  const [users, setUsers] = React.useState<AuthAccount[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [toast, setToast] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Set password inline state
  const [resetUserId, setResetUserId] = React.useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = React.useState('');
  const [copiedLinkFor, setCopiedLinkFor] = React.useState<string | null>(null);

  // New account form
  const [newName, setNewName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [newRole, setNewRole] = React.useState<'agency' | 'client'>('agency');
  const [newClientId, setNewClientId] = React.useState('');

  const flash = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadUsers = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/users');
      const data = await res.json();
      if (data.success && Array.isArray(data.users)) {
        setUsers(data.users);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || newPassword.length < 6) {
      flash('err', 'Vul een geldig e-mailadres en wachtwoord (min. 6 tekens) in.');
      return;
    }
    const res = await fetch('/api/auth/create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim() || newEmail.split('@')[0],
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        clientId: newRole === 'client' ? newClientId || undefined : undefined,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      flash('ok', `Account voor ${newEmail} direct aangemaakt & geactiveerd!`);
      await loadUsers();
    } else {
      flash('err', data.error || 'Kon account niet aanmaken');
    }
  };

  const handleSetPassword = async (userId: string, email: string) => {
    if (resetPasswordVal.length < 6) {
      flash('err', 'Kies een wachtwoord van minstens 6 tekens.');
      return;
    }
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password: resetPasswordVal }),
    });
    const data = await res.json();
    if (data.success) {
      setResetUserId(null);
      setResetPasswordVal('');
      flash('ok', `Wachtwoord ingesteld & account geactiveerd voor ${email}! Deze persoon kan nu direct inloggen.`);
      await loadUsers();
    } else {
      flash('err', data.error || 'Kon wachtwoord niet instellen');
    }
  };

  const handleCopyRecoveryLink = async (email: string) => {
    const res = await fetch('/api/auth/generate-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (data.success && data.actionLink) {
      navigator.clipboard?.writeText(data.actionLink).catch(() => {});
      setCopiedLinkFor(email);
      flash('ok', `Persoonlijke wachtwoord-instellink gekopieerd voor ${email}! Stuur deze door via WhatsApp of e-mail.`);
      setTimeout(() => setCopiedLinkFor(null), 3000);
    } else {
      flash('err', data.error || 'Kon link niet genereren');
    }
  };

  const handleDeleteUser = async (user: AuthAccount) => {
    if (!window.confirm(`Account "${user.email}" definitief verwijderen uit het portaal?`)) return;
    const res = await fetch(`/api/auth/users/${user.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      flash('ok', `Account ${user.email} verwijderd.`);
      await loadUsers();
    } else {
      flash('err', data.error || 'Kon account niet verwijderen');
    }
  };

  return (
    <Card className="p-6 space-y-6 mt-8 border border-line">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-control bg-ink text-accent flex items-center justify-center">
            <Shield size={20} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">Portaal Accounts & Toegang (Login Beheer)</h3>
            <p className="text-xs text-ink-muted">
              Beheer alle Studio Graaf- en klantaccounts, activeer openstaande uitnodigingen of stel direct een nieuw wachtwoord in.
            </p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={loadUsers} disabled={loading} className="gap-1.5">
          <RefreshCw size={14} className={loading ? 'animate-spin text-ink' : 'text-ink'} />
          Ververs
        </Button>
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-card text-xs font-semibold flex items-center gap-2 border ${
            toast.type === 'ok'
              ? 'bg-success-soft border-success/25 text-success'
              : 'bg-danger-soft border-danger/25 text-danger'
          }`}
        >
          {toast.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Existing Accounts List */}
      <div className="space-y-3">
        {users.map((u) => (
          <div key={u.id} className="p-4 rounded-card bg-canvas border border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-ink">{u.name}</span>
                  <span className="text-xs text-ink-muted font-medium">{u.email}</span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                      u.role === 'agency' ? 'bg-selected text-ink' : 'bg-info-soft text-info'
                    }`}
                  >
                    {u.role === 'agency' ? 'Studio Graaf (Admin)' : 'Klant Portaal'}
                  </span>
                  {u.confirmed ? (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-success-soft text-success inline-flex items-center gap-1">
                      <CheckCircle2 size={11} /> Actief
                    </span>
                  ) : (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-warning-soft text-warning inline-flex items-center gap-1">
                      <AlertCircle size={11} /> Nog niet geactiveerd
                    </span>
                  )}
                </div>
                <div className="text-xs text-ink-subtle mt-0.5">
                  {u.lastSignIn
                    ? `Laatst aangemeld: ${new Date(u.lastSignIn).toLocaleString('nl-BE')}`
                    : 'Nog nooit aangemeld'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setResetUserId(resetUserId === u.id ? null : u.id);
                    setResetPasswordVal('');
                  }}
                  className="gap-1.5 text-xs"
                >
                  <KeyRound size={13} className="text-ink" />
                  {u.confirmed ? 'Nieuw wachtwoord' : 'Activeer & stel wachtwoord in'}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleCopyRecoveryLink(u.email)}
                  className="gap-1.5 text-xs"
                >
                  {copiedLinkFor === u.email ? <Check size={13} className="text-success" /> : <LinkIcon size={13} />}
                  {copiedLinkFor === u.email ? 'Link gekopieerd!' : 'Kopieer instellink'}
                </Button>

                <button
                  onClick={() => handleDeleteUser(u)}
                  className="p-2 text-ink-subtle hover:text-danger hover:bg-danger-soft rounded-control cursor-pointer"
                  title="Verwijder account"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {resetUserId === u.id && (
              <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  placeholder="Typ nieuw wachtwoord (min. 6 tekens)..."
                  className="flex-1 min-w-[220px] rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
                <Button size="sm" onClick={() => handleSetPassword(u.id, u.email)}>
                  Opslaan & Direct Activeren
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setResetUserId(null)}>
                  Annuleren
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create New Account Form */}
      <form onSubmit={handleCreateUser} className="p-5 rounded-card bg-hover border border-line-strong space-y-4">
        <div className="text-xs font-semibold text-ink flex items-center gap-2">
          <UserPlus size={15} className="text-ink" />
          Nieuw Account Aanmaken (direct actief, geen bevestigingsmail nodig)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input
            required
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Naam (bv. Warre)"
            className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />
          <input
            required
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="naam@studio-graaf.be"
            className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />
          <input
            required
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Tijdelijk wachtwoord"
            className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as 'agency' | 'client')}
            className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          >
            <option value="agency">Studio Graaf (Admin)</option>
            <option value="client">Klant (Portaal)</option>
          </select>
          <Button type="submit" className="justify-center">
            Account Aanmaken
          </Button>
        </div>
        {newRole === 'client' && clients.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-ink-muted">Koppel aan klant in Client Hub:</span>
            <select
              value={newClientId}
              onChange={(e) => setNewClientId(e.target.value)}
              className="rounded-control px-3 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            >
              <option value="">-- Kies klant --</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}
      </form>
    </Card>
  );
};
