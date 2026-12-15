import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Mail, Lock, Eye, EyeOff, Check, AlertCircle } from 'lucide-react';

interface LoginScreenProps {
  onLoginSuccess: (session: any) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError('Vul eerst je e-mailadres in om een wachtwoord-herstellink te ontvangen.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setResetSentMsg(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setResetSentMsg(`Herstellink verstuurd naar ${email.trim()}! Controleer je inbox (of spam).`);
    } catch (err: any) {
      setError(err.message || 'Kon geen herstellink versturen.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;
      if (data.session) {
        onLoginSuccess(data.session);
      }
    } catch (err: any) {
      setError(err.message === 'Invalid login credentials' ? 'Ongeldig e-mailadres of wachtwoord' : err.message || 'Fout bij inloggen');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 md:p-8 selection:bg-ink selection:text-white">
      <div className="w-full max-w-[1000px] bg-white rounded-card shadow-overlay border border-line flex flex-col md:flex-row overflow-hidden md:min-h-[650px] p-3">
        
        {/* Left Form Side */}
        <div className="w-full md:w-1/2 flex flex-col justify-center px-6 md:px-16 pt-24 pb-12 md:py-12 relative">
          
          <img src="/logo.png" alt="Studio Graaf" className="h-6 object-contain absolute top-8 left-8 md:left-12" />
          
          <div className="max-w-[340px] mx-auto w-full">
            <div className="mb-10 text-center">
              <h1 className="text-2xl font-semibold text-ink tracking-tight mb-2">Welkom terug</h1>
              <p className="text-sm font-medium text-ink-subtle">Vul hieronder je gegevens in</p>
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-card bg-danger-soft border border-danger/25 text-danger text-xs font-semibold flex items-start gap-3">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {resetSentMsg && (
              <div className="mb-6 p-4 rounded-card bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-start gap-3">
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resetSentMsg}</span>
              </div>
            )}

            <form onSubmit={handleEmailLogin} className="space-y-5">
              
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-md text-ink text-sm peer rounded-control border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  placeholder="E-mailadres"
                  required
                />
                <div className="absolute inset-y-0 right-0 pr-5 flex items-center pointer-events-none text-ink-subtle peer-focus:text-ink transition-colors">
                  <Mail className="h-4 w-4" />
                </div>
              </div>

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-md text-ink text-sm peer rounded-control border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  placeholder="Wachtwoord"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-5 flex items-center text-ink-subtle hover:text-ink-muted peer-focus:text-ink transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading || !email || !password}
                className="w-full min-h-11 py-1.5 sm:min-h-9 px-3.5 bg-ink hover:bg-ink/85 text-white rounded-control font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-4"
              >
                {isLoading ? 'Bezig met inloggen...' : 'Aanmelden'}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-xs font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                >
                  Wachtwoord vergeten of eerste keer aanmelden?
                </button>
              </div>
              
              
            </form>
          </div>
        </div>

        {/* Right Image Side */}
        <div className="hidden md:block w-1/2 relative rounded-card overflow-hidden bg-hover">
          <img 
            src="https://images.unsplash.com/photo-1581291518633-83b4ebd1d83e?q=80&w=2564&auto=format&fit=crop" 
            alt="Studio Graaf Digital Agency" 
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-ink/25"></div>
        </div>

      </div>
    </div>
  );
};
