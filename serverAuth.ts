import crypto from "crypto";
import path from "path";
import type { NextFunction, Request, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Toegangscontrole voor alle /api-routes.
 *
 * Uitgangspunt: alles is dicht. Een route die hieronder niet als openbaar of
 * als klantroute staat, is alleen voor ingelogde teamleden. Nieuwe routes zijn
 * dus vanzelf beveiligd.
 */

export type Auth = { role: "team" } | { role: "client"; clientId: string };

const TEAM_DOMAIN = "@studio-graaf.be";
const UUID = "[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
const UUID_PATTERN = new RegExp(`^${UUID}$`);
const FILE_STREAM = /^\/onedrive\/file\/([^/]+)\/stream$/;

// Bereikbaar zonder login: de offertelink voor prospects en de Teamleader-terugkeer (die controleert `state`).
const PUBLIC_ROUTES: [string, RegExp][] = [
  ["GET", /^\/health$/],
  ["GET", new RegExp(`^/quotes/${UUID}(?:/presentation)?$`)],
  ["POST", /^\/analytics\/track$/],
  ["POST", /^\/signature\/notify$/],
  ["GET", /^\/teamleader\/callback$/],
];

export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_PATTERN.test(value);

export const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// --- Ondertekende links -----------------------------------------------------
// <img>, <iframe> en downloadlinks kunnen geen login meesturen. Wie een bestand
// mag zien, krijgt daarom een tijdelijke link met handtekening.

// Pas bij gebruik bepaald: dotenv is nog niet geladen wanneer dit bestand wordt geïmporteerd.
let linkKey: Buffer | undefined;
const getLinkKey = () =>
  (linkKey ??= crypto
    .createHmac("sha256", process.env.SUPABASE_SERVICE_KEY || crypto.randomBytes(32))
    .update("graaf-signed-links")
    .digest());

export const sign = (...parts: (string | number)[]) =>
  crypto.createHmac("sha256", getLinkKey()).update(JSON.stringify(parts.map(String))).digest("base64url");

export function verify(signature: unknown, ...parts: (string | number)[]) {
  if (typeof signature !== "string") return false;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(...parts));
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const FILE_LINK_TTL_MS = 8 * 60 * 60 * 1000;

export function signedFileUrl(itemId: string) {
  const exp = Date.now() + FILE_LINK_TTL_MS;
  return `/api/onedrive/file/${encodeURIComponent(itemId)}/stream?exp=${exp}&sig=${sign("file", itemId, exp)}`;
}

function hasValidFileSignature(req: Request) {
  const match = req.method === "GET" && req.path.match(FILE_STREAM);
  if (!match) return false;
  const exp = String(req.query.exp || "");
  if (!(Number(exp) > Date.now())) return false;
  try {
    return verify(req.query.sig, "file", decodeURIComponent(match[1]), exp);
  } catch {
    return false;
  }
}

export function createState() {
  const exp = Date.now() + 10 * 60 * 1000;
  return `${exp}.${sign("teamleader", exp)}`;
}

export function isValidState(state: unknown) {
  const [exp, signature] = String(state || "").split(".");
  return Number(exp) > Date.now() && verify(signature, "teamleader", exp);
}

// --- Wie is dit? ------------------------------------------------------------

/** user_metadata kan een gebruiker zelf wijzigen en geeft daarom nooit rechten. */
export function resolveAuth(user: any): Auth | null {
  const { role, client_id: clientId } = user?.app_metadata || {};
  if (role === "agency") return { role: "team" };
  if (role === "client") return isUuid(clientId) ? { role: "client", clientId } : null;

  const email = String(user?.email || "").toLowerCase();
  const extraTeam = (process.env.TEAM_EMAILS || "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  const isTeamEmail = email.endsWith(TEAM_DOMAIN) || extraTeam.includes(email);
  if (user?.email_confirmed_at && isTeamEmail && user.user_metadata?.role !== "client") return { role: "team" };
  return null;
}

const CACHE_MS = 30_000;
const cache = new Map<string, { auth: Auth | null; userId: string; expires: number }>();

export function createAuthenticate(supabase: SupabaseClient | null) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (PUBLIC_ROUTES.some(([method, path]) => method === req.method && path.test(req.path))) return next();
    if (hasValidFileSignature(req)) return next();

    if (!supabase) return res.status(503).json({ success: false, error: "Inloggen is niet geconfigureerd op de server" });

    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return res.status(401).json({ success: false, error: "Log eerst in" });

    let entry = cache.get(token);
    if (!entry || entry.expires < Date.now()) {
      const { data, error } = await supabase.auth.getUser(token).catch((e) => ({ data: { user: null }, error: e }));
      if (error && !(error.status >= 400 && error.status < 500)) {
        return res.status(503).json({ success: false, error: "Login kon niet gecontroleerd worden, probeer opnieuw" });
      }
      if (error || !data.user) return res.status(401).json({ success: false, error: "Je sessie is verlopen, log opnieuw in" });

      entry = { auth: resolveAuth(data.user), userId: data.user.id, expires: Date.now() + CACHE_MS };
      if (!entry.auth) console.warn(`[Auth] Account zonder geldige rol geweigerd: ${data.user.id}`);
      if (cache.size > 500) cache.clear();
      cache.set(token, entry);
    }

    if (!entry.auth) return res.status(403).json({ success: false, error: "Dit account heeft nog geen toegang" });
    res.locals.auth = entry.auth;
    res.locals.userId = entry.userId;
    next();
  };
}

// --- Wat mag een klant? -----------------------------------------------------

export async function getClientProjects(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase.from("projects").select("id, name, clients(name)").eq("client_id", clientId);
  if (error) throw error;
  return (data || []) as any[];
}

/** Draait na express.json(), want sommige controles kijken in de body. */
export function createAuthorizeClient(supabase: SupabaseClient | null) {
  // Geeft true als het project van de klant is. De namen bepalen de OneDrive-map
  // en komen daarom uit de database, niet uit het verzoek.
  const ownProject = async (req: Request, clientId: string, projectId: unknown) => {
    const project = (await getClientProjects(supabase!, clientId)).find((p) => p.id === projectId);
    if (!project) return false;
    const names = { clientName: project.clients?.name || "Klant", projectName: project.name };
    Object.assign(req.query, names);
    if (req.body) Object.assign(req.body, names);
    return true;
  };

  const isAllowed = async (req: Request, clientId: string): Promise<boolean> => {
    const route = `${req.method} ${req.path}`;
    let match: RegExpMatchArray | null;

    if (route === "GET /portal/state") return true; // antwoord wordt gefilterd in de route
    if (route === "POST /portal/notify-event") {
      const { data } = await supabase!.from("clients").select("name").eq("id", clientId).maybeSingle();
      req.body = { ...req.body, clientName: data?.name };
      return true;
    }
    if (route === "POST /portal/change-requests") {
      req.body = { ...req.body, authorRole: "client" };
      return ownProject(req, clientId, req.body.projectId);
    }
    if ((match = route.match(/^GET \/onedrive\/project\/([^/]+)\/files$/))) return ownProject(req, clientId, match[1]);
    if ((match = route.match(/^POST \/onedrive\/project\/([^/]+)\/share-link$/))) return ownProject(req, clientId, match[1]);
    if ((match = route.match(/^GET \/buffer\/client\/([^/]+)\/(?:config|posts)$/))) return match[1] === clientId;
    if ((match = route.match(/^POST \/buffer\/post\/([^/]+)\/review$/))) {
      // De sleutel komt mee met de posts die deze klant mag zien
      if (!verify(req.body?.reviewKey, "review", clientId, decodeURIComponent(match[1]))) return false;
      req.body = { ...req.body, authorRole: "client" };
      return true;
    }
    return false;
  };

  return async (req: Request, res: Response, next: NextFunction) => {
    const auth: Auth | undefined = res.locals.auth;
    if (auth?.role !== "client") return next(); // team, of een openbare route
    try {
      if (await isAllowed(req, auth.clientId)) return next();
    } catch (error) {
      console.error("[Auth] Controle mislukt:", error);
    }
    res.status(403).json({ success: false, error: "Je hebt geen toegang tot deze gegevens" });
  };
}

// --- Bestanden op de server -------------------------------------------------

const PRIVATE_FILES = /^\/(\.[^/]+|data|[^/]+\.sql|server[^/]*\.ts|app_settings\.json[^/]*)(\/|$)/i;

/** De Vite-ontwikkelserver deelt de hele projectmap; gegevens en sleutels horen daar niet bij. */
export function blockPrivateFiles(req: Request, res: Response, next: NextFunction) {
  let file: string;
  try {
    file = path.posix.normalize(decodeURIComponent(req.path));
  } catch {
    return res.status(400).end();
  }
  // Vite levert dezelfde bestanden ook via /@fs/<volledig pad>
  const viaFs = `/@fs${process.cwd()}`;
  if (file.toLowerCase().startsWith(viaFs.toLowerCase())) file = file.slice(viaFs.length);
  if (PRIVATE_FILES.test(file)) return res.status(404).end();
  next();
}
