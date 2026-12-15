import type { User } from '@supabase/supabase-js';

export type Access = { role: 'agency' } | { role: 'client'; clientId: string } | null;

/**
 * Bepaalt welke omgeving iemand ziet. Gebruikt net als de server en de database
 * `app_metadata`, want `user_metadata` kan een gebruiker zelf wijzigen.
 * Zonder geldige rol is er geen toegang, ook niet tot de teamomgeving.
 */
export function getAccess(user?: User | null): Access {
  if (!user) return null;
  const { role, client_id: clientId } = user.app_metadata || {};
  if (role === 'agency') return { role: 'agency' };
  if (role === 'client') return clientId ? { role: 'client', clientId } : null;

  const isTeamEmail = user.email?.toLowerCase().endsWith('@studio-graaf.be');
  return isTeamEmail && user.user_metadata?.role !== 'client' ? { role: 'agency' } : null;
}
