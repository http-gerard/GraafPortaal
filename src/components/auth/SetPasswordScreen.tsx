import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Lock, ArrowRight, CheckCircle2 } from 'lucide-react';

interface SetPasswordScreenProps {
  onComplete: () => void;
}

export const SetPasswordScreen: React.FC<SetPasswordScreenProps> = ({ onComplete }) => {
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.updateUser({
        password: password
      });

      if (error) throw error;
      
      setSuccess(true);
      setTimeout(() => {
        onComplete();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Fout bij het instellen van je wachtwoord');
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-card shadow-overlay w-full max-w-md text-center space-y-4">
          <div className="w-16 h-16 bg-success-soft rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8 text-success" />
          </div>
          <h2 className="text-2xl font-semibold text-ink">Wachtwoord Ingesteld!</h2>
          <p className="text-ink-muted">Je account is nu veilig ingesteld. Je wordt doorgestuurd naar je portaal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-card shadow-overlay border border-line overflow-hidden p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-selected rounded-full flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6 text-ink" />
          </div>
          <h1 className="text-2xl font-semibold text-ink">Welkom!</h1>
          <p className="text-ink-muted text-sm">Stel een veilig wachtwoord in voor je nieuwe account om de registratie te voltooien.</p>
        </div>

        {error && (
          <div className="p-3 bg-danger-soft text-danger text-sm rounded-control border border-danger/25">
            {error}
          </div>
        )}

        <form onSubmit={handleSetPassword} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-muted block">Nieuw Wachtwoord</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              placeholder="Minimaal 6 karakters"
              minLength={6}
              required
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || password.length < 6}
            className="w-full flex items-center justify-center gap-2 min-h-11 py-1.5 sm:min-h-9 px-3.5 bg-ink hover:bg-ink/85 text-white rounded-control font-medium text-sm transition-colors disabled:opacity-50"
          >
            {isLoading ? 'Bezig met opslaan...' : 'Wachtwoord Opslaan'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
