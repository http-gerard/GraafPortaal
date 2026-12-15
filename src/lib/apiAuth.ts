import { supabase } from './supabase';

/**
 * Stuurt bij elk verzoek naar onze eigen /api de login mee. Zo hoeft niet elk
 * scherm daar zelf aan te denken. Verzoeken naar andere adressen blijven ongemoeid.
 */
export function installApiAuth() {
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return originalFetch(input, init);

    const { data } = await supabase.auth.getSession();
    if (!data.session) return originalFetch(input, init);

    const headers = new Headers(init?.headers ?? request?.headers);
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
    return originalFetch(input, { ...init, headers });
  };
}

/** Opent de Teamleader-koppeling. Het tabblad gaat meteen open, anders blokkeert de browser het. */
export async function openTeamleaderAuth() {
  const tab = window.open('', '_blank');
  try {
    const res = await fetch('/api/teamleader/auth');
    const data = await res.json();
    if (!data.url) throw new Error(data.error || 'Kon Teamleader niet openen');
    if (tab) {
      tab.opener = null;
      tab.location.href = data.url;
    } else {
      window.location.href = data.url;
    }
  } catch (err: any) {
    tab?.close();
    alert(err?.message || 'Kon Teamleader niet openen');
  }
}
