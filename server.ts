import express from 'express';
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import nodemailer from "nodemailer";
import { createClient } from "@supabase/supabase-js";
import {
  type Auth,
  blockPrivateFiles,
  createAuthenticate,
  createAuthorizeClient,
  createState,
  escapeHtml,
  getClientProjects,
  isUuid,
  isValidState,
  sign,
  signedFileUrl,
} from "./serverAuth";
import {
  readPortalStore,
  updatePortalStore,
  BalanceEntry,
  LeaveEntry,
  MonthlyProject,
  ProjectChangeRequest,
  SharedNote,
  TicketCreditTransaction,
  BtwPeriod,
  initCloudStateSync,
  syncSettingsToCloud,
} from "./serverPortalStore";
import { registerGranolaRoutes } from "./serverGranola";
import { readQuote, registerQuoteRoutes, withQuoteLock } from "./serverQuotes";
import { ensureDepositInvoiceTask, registerProjectRoutes, startDeadlineReminders, today } from "./serverProjects";
import {
  GERARD,
  getTransporter,
  internalMail,
  PORTAL_URL,
  readMailSettings,
  sendClientMail,
  sendInternalNotification,
  sendMail,
} from "./serverMail";
import { retainerEndDate } from "./src/lib/retainers";
import { DEFAULT_INVITE_BODY, DEFAULT_INVITE_SUBJECT, fillTemplate } from "./src/lib/emailTemplate";


dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
let supabaseAdmin = null;
if (supabaseUrl && supabaseKey) {
  supabaseAdmin = createClient(supabaseUrl, supabaseKey);
}


const app = express();
const PORT = 3000;

// Toegangscontrole: zie serverAuth.ts. Moet vóór alle routes blijven staan.
app.use("/api", createAuthenticate(supabaseAdmin));
app.use(express.json({ limit: "10mb" }));
app.use("/api", createAuthorizeClient(supabaseAdmin));

// --- E-mail: opmaak en verzending staan in serverMail.ts ---
app.post("/api/send-email", async (req, res) => {
  try {
    const { to, subject, htmlBody, cc, bcc, replyTo } = req.body;
    if (!to || !subject || !htmlBody) {
      return res.status(400).json({ error: "Ontvanger, onderwerp of bericht ontbreekt" });
    }
    const info = await sendMail({ to, cc, bcc, replyTo, subject, html: htmlBody });
    console.log("Email sent: %s", info.messageId);
    return res.json({
      success: true,
      messageId: info.messageId,
      previewUrl: nodemailer.getTestMessageUrl(info) // Handig voor dev met Ethereal
    });
  } catch (error: any) {
    console.error("Error sending email:", error);
    return res.status(500).json({ error: error.message });
  }
});

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// AI Meeting Notes to Quote Proposal Generation Endpoint
app.post("/api/ai/generate-quote", async (req, res) => {
  try {
    const { meetingNotes, catalogContext } = req.body;

    if (!meetingNotes || typeof meetingNotes !== "string" || !meetingNotes.trim()) {
      return res.status(400).json({ error: "Geen meeting notities opgegeven." });
    }

    const cfg = getEffectiveAiConfig();
    if (!cfg.anthropicKey && !cfg.geminiKey) {
      return res.status(400).json({ success: false, code: "NO_AI_KEY", error: "Geen AI-sleutel ingesteld." });
    }

    const systemPrompt = `Je bent de Senior Lead Solution Architect & Sales Director bij Studio Graaf (een toonaangevend Belgisch digitaal bureau gevestigd in Herselt).
Jouw taak is om ruwe meeting notities, audio transcripts of gespreksverslagen van een intakegesprek met een potentiële klant om te zetten in een doordacht, professioneel offertevoorstel conform de diensten en stijl van Studio Graaf.

Studio Graaf staat voor:
- Minimalistische esthetiek, uitzonderlijk hoge conversie en robuuste techniek.
- Eerlijke vaste prijzen en modulaire uitbreidbaarheid.
- Offertes hebben altijd:
  1. Een professionele, wervende projectnaam (bijv. "E-Commerce Platform & Rebranding Bakkerij De Vries" of "B2B Klantenportaal & Maatwerk Applicatie").
  2. Een krachtige project samenvatting (1-2 zinnen die het einddoel en de zakelijke impact beschrijven).
  3. Gedetecteerde klantgegevens (bedrijfsnaam, contactpersoon, email, telefoon, adres, BTW-nummer indien vermeld in de notities, anders realistische defaults).
  4. Een selectie van specifieke service IDs uit de catalogus die het best aansluiten bij de behoeften van de klant.
  5. Een persoonlijke, warme introductietekst gericht aan de contactpersoon.
  6. 4 duidelijke realisatiefases met realistische doorlooptijden en deliverables.

Catalogus van beschikbare diensten en categorieën:
${JSON.stringify(catalogContext || {}, null, 2)}

Genereer een gestructureerde JSON output die exact voldoet aan het gevraagde schema.`;

    if (cfg.anthropicKey && (cfg.provider !== "gemini" || !cfg.geminiKey)) {
      const claudeRes = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": cfg.anthropicKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 4096,
          system: `${systemPrompt}

Antwoord met ENKEL geldige JSON in exact dit formaat:
{
  "projectName": "", "projectSummary": "", "customIntroMessage": "", "aiRationale": "2-3 zinnen",
  "client": { "companyName": "", "contactPerson": "", "email": "" },
  "selectedServiceIds": ["srv-..."],
  "timelinePhases": [{ "phaseNumber": 1, "title": "", "duration": "", "description": "", "deliverables": [""] }]
}`,
          messages: [{ role: "user", content: `Notities van het gesprek:\n"""\n${meetingNotes}\n"""` }],
        }),
      });
      const claudeData: any = await claudeRes.json();
      if (!claudeRes.ok) throw new Error(claudeData?.error?.message || `Claude API fout (${claudeRes.status})`);
      const proposal = extractJsonObject(claudeData.content?.find((c: any) => c.type === "text")?.text || "");
      if (!proposal) throw new Error("De AI gaf geen bruikbaar antwoord, probeer het opnieuw.");
      return res.json({ success: true, proposal });
    }

    const ai = new GoogleGenAI({ apiKey: cfg.geminiKey });
    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: systemPrompt },
            {
              text: `Hier zijn de intake notities van het gesprek:\n"""\n${meetingNotes}\n"""\n\nAnalyseer de notities en genereer een compleet offertevoorstel in JSON.`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectName: {
              type: Type.STRING,
              description: "Professionele en wervende naam voor het project",
            },
            projectSummary: {
              type: Type.STRING,
              description: "Korte samenvatting van de doelstelling en zakelijke impact",
            },
            customIntroMessage: {
              type: Type.STRING,
              description: "Persoonlijk begeleidend schrijven aan de klant",
            },
            client: {
              type: Type.OBJECT,
              properties: {
                companyName: { type: Type.STRING },
                contactPerson: { type: Type.STRING },
                jobTitle: { type: Type.STRING },
                email: { type: Type.STRING },
                phone: { type: Type.STRING },
                vatNumber: { type: Type.STRING },
                address: { type: Type.STRING },
                postalCode: { type: Type.STRING },
                city: { type: Type.STRING },
                country: { type: Type.STRING },
                website: { type: Type.STRING },
              },
              required: ["companyName", "contactPerson", "email"],
            },
            selectedServiceIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Lijst van geselecteerde service IDs uit de catalogus (bijv. srv-web-basis, srv-brand-basis, etc.)",
            },
            serviceQuantities: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  serviceId: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                },
                required: ["serviceId", "quantity"],
              },
            },
            overallDiscountPercent: {
              type: Type.NUMBER,
              description: "Eventuele korting in procenten (0 indien geen)",
            },
            timelinePhases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  phaseNumber: { type: Type.NUMBER },
                  title: { type: Type.STRING },
                  duration: { type: Type.STRING },
                  description: { type: Type.STRING },
                  deliverables: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ["phaseNumber", "title", "duration", "description", "deliverables"],
              },
            },
            aiRationale: {
              type: Type.STRING,
              description: "Korte toelichting van de AI waarom deze scope en diensten zijn aanbevolen",
            },
          },
          required: [
            "projectName",
            "projectSummary",
            "customIntroMessage",
            "client",
            "selectedServiceIds",
            "timelinePhases",
            "aiRationale",
          ],
        },
      },
    });

    const responseText = response.text || "{}";
    const parsedData = JSON.parse(responseText);

    return res.json({ success: true, proposal: parsedData });
  } catch (error: any) {
    console.error("AI Quote generation error:", error);
    return res.status(500).json({
      success: false,
      error: error?.message || "Er is een fout opgetreden bij het genereren van het voorstel.",
    });
  }
});

// Ondertekenen, getekende offertes en eigen presentaties: zie serverQuotes.ts
registerQuoteRoutes(app, {
  supabase: supabaseAdmin,
  onSigned: ensureMonthlyProjectFromQuote,
  convertToPdf: convertPresentationToPdf,
});

// Sync quote to portal store so client web viewer can retrieve it
app.post("/api/quotes/sync-portal", async (req, res) => {
  // Now relies purely on Supabase!
  return res.json({ success: true, quoteId: req.body?.quote?.id });
});

// Fetch live telemetry for a quote

// 1-Click Project Launch from Signed Quote:
// Creates/matches Client Hub client + contact, Project + 5 phases, OneDrive folder, and Monthly Project (idempotent)
app.post("/api/quotes/:quoteId/launch-project", async (req, res) => {
  try {
    if (!supabaseAdmin) return res.status(500).json({ success: false, error: "Supabase niet geconfigureerd" });
    const { quoteId } = req.params;
    let quote: any = req.body?.quote;

    if (!quote) {
      const { data } = await supabaseAdmin.from("quotes").select("full_data").eq("id", quoteId).maybeSingle();
      quote = data?.full_data;
    }
    if (!quote) return res.status(404).json({ success: false, error: "Offerte niet gevonden" });

    const companyName = String(quote.client?.companyName || "Nieuwe Klant").trim();
    const projectName = String(quote.projectName || `Project ${companyName}`).trim();
    const normalize = (s: string) =>
      s.toLowerCase().replace(/\b(bv|bvba|nv|vof|commv|cv|vzw)\b/g, "").replace(/[^a-z0-9]/g, "");

    // 1. Find or create Client in Client Hub
    const { data: existingClients } = await supabaseAdmin.from("clients").select("id, name");
    const targetNorm = normalize(companyName);
    let clientId = (existingClients || []).find((c: any) => normalize(c.name || "") === targetNorm)?.id;
    let clientCreated = false;

    if (!clientId) {
      const addressParts = [
        quote.client?.address,
        `${quote.client?.postalCode || ""} ${quote.client?.city || ""}`.trim(),
      ].filter(Boolean);
      const { data: insertedClient, error: clientErr } = await supabaseAdmin
        .from("clients")
        .insert([{
          name: companyName,
          industry: "",
          status: "Actief",
          address: addressParts.join(", ") || "",
        }])
        .select("id")
        .single();
      if (clientErr) throw clientErr;
      clientId = insertedClient.id;
      clientCreated = true;

      if (quote.client?.contactPerson || quote.client?.email) {
        await supabaseAdmin.from("client_contacts").insert([{
          client_id: clientId,
          name: quote.client?.contactPerson || companyName,
          email: quote.client?.email || "",
          phone: quote.client?.phone || "",
          role: quote.client?.jobTitle || "Primair contact",
        }]);
      }
    }

    // 2. Detect Project Category from selected items
    const selectedItems = Array.isArray(quote.items) ? quote.items.filter((i: any) => i.selected) : [];
    const hay = selectedItems.map((i: any) => `${i.name || ""} ${i.categoryId || ""}`).join(" ").toLowerCase();
    let category = "Website";
    if (hay.includes("brand") || hay.includes("huisstijl") || hay.includes("logo")) category = "Branding";
    else if (hay.includes("social") || hay.includes("instagram") || hay.includes("facebook")) category = "Sociale Media";
    else if (hay.includes("ads") || hay.includes("advertentie") || hay.includes("meta") || hay.includes("google")) category = "Advertentie";
    if (hay.includes("website") || hay.includes("webshop")) category = "Website";

    // 3. Find or create Project
    const { data: existingProjects } = await supabaseAdmin
      .from("projects")
      .select("id, name, client_id")
      .eq("client_id", clientId);
    let projectId =
      quote.launchedProjectId ||
      (existingProjects || []).find((p: any) => normalize(p.name || "") === normalize(projectName))?.id;
    let projectCreated = false;

    if (!projectId) {
      const { data: insertedProject, error: projErr } = await supabaseAdmin
        .from("projects")
        .insert([{
          name: projectName,
          description: quote.projectSummary || `Opstart vanuit getekende offerte ${quote.quoteNumber || ""}`.trim(),
          client_id: clientId,
          status: "Open",
          progress: 0,
          category,
        }])
        .select("id")
        .single();
      if (projErr) throw projErr;
      projectId = insertedProject.id;
      projectCreated = true;
      await ensureDepositInvoiceTask(supabaseAdmin, projectId, quote.paymentTerms).catch((e) =>
        console.error("Taak voor voorschotfactuur aanmaken mislukt:", e)
      );
    }

    // 4. Initialize 5 Project Phases in portal_store (if not yet set)
    const phasesFromQuote =
      Array.isArray(quote.timelinePhases) && quote.timelinePhases.length > 0
        ? quote.timelinePhases.slice(0, 5).map((tp: any, idx: number) => ({
            id: `phase-${projectId}-${idx + 1}`,
            name: tp.title || `Fase ${idx + 1}`,
            description: tp.description || "",
            status: idx === 0 ? ("Actief" as const) : ("Gepland" as const),
            deliverables: Array.isArray(tp.deliverables) ? tp.deliverables : [],
            clientVisible: true,
          }))
        : [
            { id: `phase-${projectId}-1`, name: "Kick-off & Strategie", description: "Intake, doelen en planning vastleggen.", status: "Actief" as const, deliverables: [], clientVisible: true },
            { id: `phase-${projectId}-2`, name: "Concept & Ontwerp", description: "Visuele richting en eerste opzet.", status: "Gepland" as const, deliverables: [], clientVisible: true },
            { id: `phase-${projectId}-3`, name: "Uitwerking & Bouw", description: "Volledige realisatie van alle onderdelen.", status: "Gepland" as const, deliverables: [], clientVisible: true },
            { id: `phase-${projectId}-4`, name: "Feedback & Aanpassingen", description: "Samen finetunen op basis van feedback.", status: "Gepland" as const, deliverables: [], clientVisible: true },
            { id: `phase-${projectId}-5`, name: "Oplevering & Livegang", description: "Finale controle en lancering.", status: "Gepland" as const, deliverables: [], clientVisible: true },
          ];

    updatePortalStore((s) => ({
      ...s,
      projectPhases: {
        ...(s.projectPhases || {}),
        [projectId]: s.projectPhases?.[projectId]?.length ? s.projectPhases[projectId] : phasesFromQuote,
      },
    }));

    // 5. Auto-create OneDrive project folder (best effort, non-blocking)
    let oneDriveCreated = false;
    try {
      const odCfg = getOneDriveConfig();
      if (odCfg.configured && odCfg.userEmail) {
        const segments = resolveProjectOneDriveSegments(projectId, companyName, projectName, odCfg.rootFolder);
        const token = await getOneDriveAccessToken();
        const folder = await ensureOneDriveFolderPath(odCfg.userEmail, token, segments);
        if (folder?.id) {
          updatePortalStore((s) => ({
            ...s,
            projectOneDriveFolders: {
              ...(s.projectOneDriveFolders || {}),
              [projectId]: folder.id,
            },
          }));
          oneDriveCreated = true;
        }
      }
    } catch (odErr) {
      console.warn("OneDrive auto-folder during quote launch skipped:", odErr);
    }

    // 6. Also ensure Monthly Project if recurring items exist
    let monthlyCreated = false;
    try {
      const mRes = await ensureMonthlyProjectFromQuote(quote);
      monthlyCreated = Boolean(mRes?.created);
    } catch {
      // ignore
    }

    // 7. Stamp launchedProjectId & launchedClientId back on quote in Supabase
    const updatedQuote = await withQuoteLock(quoteId, async () => {
      const stamped = {
        ...((await readQuote(supabaseAdmin, quoteId)) || quote),
        launchedClientId: clientId,
        launchedProjectId: projectId,
        launchedAt: new Date().toISOString(),
      };
      const { error } = await supabaseAdmin.from("quotes").update({ full_data: stamped }).eq("id", quoteId);
      if (error) throw error;
      return stamped;
    });

    res.json({
      success: true,
      clientId,
      projectId,
      clientCreated,
      projectCreated,
      oneDriveCreated,
      monthlyCreated,
      quote: updatedQuote,
    });
  } catch (err: any) {
    console.error("Launch project from quote error:", err);
    res.status(500).json({ success: false, error: err?.message || "Kon project niet opstarten" });
  }
});

// Get quote by ID
app.get("/api/quotes/:quoteId", async (req, res) => {
  try {
    if (!supabaseAdmin) return res.status(500).json({ error: "Supabase not configured" });
    const fullQuote = await readQuote(supabaseAdmin, req.params.quoteId);

    if (fullQuote) {
      // Openbare link: leesstatistieken en interne notities horen hier niet bij
      const { analytics, intakeNotes, ...quote } = fullQuote;
      return res.json({ success: true, quote });
    } else {
      return res.status(404).json({ error: "Quote not found" });
    }
  } catch (err) {
    return res.status(500).json({ error: "Server error fetching quote" });
  }
});

app.get("/api/analytics/:quoteId", async (req, res) => {
  const { quoteId } = req.params;
  if (!supabaseAdmin) return res.json({ success: true, analytics: null });
  const { data } = await supabaseAdmin.from('quotes').select('full_data').eq('id', quoteId).maybeSingle();
  if (data && data.full_data && data.full_data.analytics) {
    res.json({ success: true, analytics: data.full_data.analytics });
  } else {
    res.json({ success: true, analytics: null });
  }
});

// Record real client tracking event

app.post("/api/analytics/track", async (req, res) => {
  // Openbare route: een onverwacht verzoek mag de server niet laten crashen
  try {
  const { quoteId, eventType, sectionId, durationSeconds = 0, deviceInfo = "Desktop • Chrome", location = "België", actionDescription, details, sessionId } = req.body;
  if (!isUuid(quoteId)) return res.status(400).json({ error: "quoteId is verplicht" });
  const nowMs = Date.now();
  if (!supabaseAdmin) return res.json({ success: true });
  return await withQuoteLock(quoteId, async () => {
  const quote = await readQuote(supabaseAdmin, quoteId);
  if (!quote) return res.json({ success: false, error: 'Quote niet gevonden' });
  
  let current = quote.analytics;
  if (!current) {
    current = { totalViews: 0, uniqueDevices: 1, totalTimeMinutes: 0, firstViewedAt: new Date().toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }), lastViewedAt: new Date().toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" }), lastDevice: deviceInfo, engagementScore: 60, sections: [ { sectionId: "pricing", name: "Investeringstabel & Prijzen", percentage: 45, timeSpentMinutes: 0, interestLevel: "normal" }, { sectionId: "scope", name: "Dienstenspecificatie & Scope", percentage: 12, timeSpentMinutes: 0, interestLevel: "normal" } ], events: [], lastSessionStartMs: {} };
  }
  if (!current.lastSessionStartMs) current.lastSessionStartMs = {};
  if (!Array.isArray(current.events)) current.events = [];
  if (!Array.isArray(current.sections)) current.sections = [];
  const nowFormatted = new Date().toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit" });
  current.lastViewedAt = 'Vandaag, ' + nowFormatted;
  current.lastDevice = deviceInfo;

  if (eventType === "session_start") {
    const sessionKey = sessionId || (deviceInfo + '_' + location);
    const lastStart = current.lastSessionStartMs[sessionKey] || 0;
    const isDuplicate = (nowMs - lastStart) < 45000;
    if (!isDuplicate) {
      current.lastSessionStartMs[sessionKey] = nowMs;
      current.totalViews += 1;
      if (current.totalViews === 1) {
        sendInternalNotification('👀 Offerte Bekeken: ' + quoteId, 'Klant heeft zojuist voor het eerst de offerte ' + quoteId + ' geopend in het portaal.<br/><br/>Dit is een goed moment voor sales om stand-by te staan!');
      }
      const isNewDevice = !current.events.some(e => e.device === deviceInfo);
      if (isNewDevice) current.uniqueDevices = Math.max(1, current.uniqueDevices + 1);
      current.events.unshift({ id: 'evt-' + nowMs + '-' + Math.random().toString(36).substr(2, 5), timestamp: 'Vandaag, ' + nowFormatted, action: actionDescription || "Offerte geopend door klant via beveiligde link", device: deviceInfo, location, icon: deviceInfo.toLowerCase().includes("mobile") || deviceInfo.toLowerCase().includes("iphone") ? "Smartphone" : "Laptop", details: details || "Nieuwe interactieve leessessie gestart", createdAtMs: nowMs });
    }
  } else if (eventType === "heartbeat" || eventType === "time_ping") {
    const addedMinutes = Number((durationSeconds / 60).toFixed(2));
    current.totalTimeMinutes = Number((current.totalTimeMinutes + addedMinutes).toFixed(2));
    if (sectionId) {
      const sec = current.sections.find(s => s.sectionId === sectionId);
      if (sec) sec.timeSpentMinutes = Number((sec.timeSpentMinutes + addedMinutes).toFixed(2));
    }
    const totalSecTime = current.sections.reduce((acc, s) => acc + s.timeSpentMinutes, 0) || 1;
    current.sections.forEach(s => {
      s.percentage = Math.round((s.timeSpentMinutes / totalSecTime) * 100);
      s.interestLevel = s.percentage >= 40 ? "high" : s.percentage >= 20 ? "medium" : "normal";
    });
  } else if (eventType === "section_view") {
    const sec = current.sections.find(s => s.sectionId === sectionId);
    if (sec && durationSeconds > 0) {
      const addedMinutes = Number((durationSeconds / 60).toFixed(2));
      sec.timeSpentMinutes = Number((sec.timeSpentMinutes + addedMinutes).toFixed(2));
      current.totalTimeMinutes = Number((current.totalTimeMinutes + addedMinutes).toFixed(2));
    }
    const lastEvent = current.events[0];
    const isRecentSame = lastEvent && lastEvent.action.includes(sec ? sec.name : sectionId || '') && (nowMs - (lastEvent.createdAtMs || 0)) < 15000;
    if (!isRecentSame && (durationSeconds >= 15 || sectionId === "pricing")) {
      current.events.unshift({ id: 'evt-' + nowMs + '-' + Math.random().toString(36).substr(2, 5), timestamp: 'Vandaag, ' + nowFormatted, action: actionDescription || 'Ingezoomd op ' + (sec ? sec.name : sectionId), device: deviceInfo, location, icon: "Eye", details: details || 'Aandachtig bekeken gedurende ' + Math.round(durationSeconds) + 's', createdAtMs: nowMs });
    }
  }

  if (current.events.length > 50) current.events = current.events.slice(0, 50);
  let score = 50 + (current.totalViews * 2) + (current.totalTimeMinutes * 1.5) + (current.events.length);
  if (current.uniqueDevices > 1) score += 10;
  current.engagementScore = Math.min(99, Math.round(score));

  const { error } = await supabaseAdmin.from('quotes').update({ full_data: { ...quote, analytics: current } }).eq('id', quoteId);
  if (error) throw error;
  return res.json({ success: true });
  });
  } catch (err) {
    console.error("Analytics track error:", err);
    return res.status(400).json({ success: false });
  }
});

// --- Persistent Settings API ---
const SETTINGS_FILE = path.join(process.cwd(), 'app_settings.json');

// Never expose raw secret keys in general settings endpoint
function withoutSecrets(settings: any) {
  const { ai_anthropic_api_key, ai_gemini_api_key, onedrive_client_secret, buffer_api_key, teamleader_tokens, granola_api_keys, ...safe } = settings;
  return safe;
}

app.get("/api/settings", (req, res) => {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = fs.readFileSync(SETTINGS_FILE, 'utf8');
      const parsed = JSON.parse(data);
      return res.json({ success: true, settings: withoutSecrets(parsed) });
    }
    res.json({ success: true, settings: {} });
  } catch (err) {
    res.json({ success: true, settings: {} });
  }
});

app.post("/api/settings", (req, res) => {
  try {
    let settings = {};
    if (fs.existsSync(SETTINGS_FILE)) {
      settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    }
    settings = { ...settings, ...req.body };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
    syncSettingsToCloud(settings);
    res.json({ success: true, settings: withoutSecrets(settings) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});



// --- Notifications API ---
app.get("/api/notifications", async (req, res) => {
  try {
    if (!supabaseAdmin) return res.json({ success: true, notifications: [] });
    const { data: quotesData } = await supabaseAdmin.from('quotes').select('full_data');
    if (!quotesData) return res.json({ success: true, notifications: [] });

    const allEvents = [];
    
    for (const row of quotesData) {
      if (!row.full_data) continue;
      const quote = row.full_data;
      const quoteName = quote.projectName || 'Offerte';
      const analytics = quote.analytics;
      
      if (analytics && analytics.events) {
        for (const ev of analytics.events) {
          let type = 'info'; 
          if (ev.action.includes('geopend')) type = 'success';
          else if (ev.action.includes('Handtekening') || ev.action.includes('getekend')) type = 'success';
          else if (ev.action.includes('Ingezoomd') || ev.action.includes('aandachtig')) type = 'alert';
          
          allEvents.push({
            id: ev.id,
            title: ev.action,
            description: quoteName + ' • ' + ev.details,
            type,
            targetTab: 'offertes',
            unread: true,
            timestamp: new Date(ev.createdAtMs || Date.now()).toISOString(),
            rawTime: ev.createdAtMs || Date.now()
          });
        }
      }
      
      if (quote.digitalSignature && quote.digitalSignature.signedAt) {
        allEvents.push({
          id: 'sig-' + quote.id,
          title: 'Offerte Ondertekend!',
          description: '"' + quote.projectName + '" is digitaal ondertekend door ' + quote.digitalSignature.signedBy + '.',
          type: 'success',
          targetTab: 'offertes',
          unread: true,
          timestamp: quote.digitalSignature.signedAt,
          rawTime: new Date(quote.digitalSignature.signedAt).getTime()
        });
      }
    }

    // 2. Project change requests from clients
    const portalStore = readPortalStore();
    for (const cr of (portalStore.projectChangeRequests || [])) {
      if (cr.authorRole === 'client') {
        const ts = cr.createdAt || new Date().toISOString();
        allEvents.push({
          id: 'cr-' + cr.id,
          title: `Aanpassing gevraagd: ${cr.title}`,
          description: `${cr.author || 'Klant'} • Status: ${cr.status}`,
          type: cr.status === 'Nieuw' ? 'alert' : 'info',
          targetTab: 'projects',
          unread: cr.status === 'Nieuw',
          timestamp: ts,
          rawTime: new Date(ts).getTime() || Date.now(),
        });
      }
    }

    // 3. Buffer Contentkalender client approvals & comments
    for (const [postId, rev] of Object.entries(portalStore.bufferPostReviews || {})) {
      if (!rev) continue;
      const lastComment = (rev.comments || []).slice().reverse().find((c) => c.authorRole === 'client');
      if (rev.status === 'approved' || rev.status === 'changes_requested' || lastComment) {
        const ts = lastComment?.createdAt || rev.updatedAt || new Date().toISOString();
        const label =
          rev.status === 'approved'
            ? 'Social post goedgekeurd'
            : rev.status === 'changes_requested'
              ? 'Aanpassing op social post'
              : 'Opmerking op social post';
        allEvents.push({
          id: 'buf-' + postId,
          title: label,
          description: `${lastComment?.author || rev.updatedBy || 'Klant'}${lastComment?.text ? ' • ' + lastComment.text.slice(0, 70) : ''}`,
          type: rev.status === 'changes_requested' ? 'alert' : 'success',
          targetTab: 'team',
          unread: rev.status === 'changes_requested',
          timestamp: ts,
          rawTime: new Date(ts).getTime() || Date.now(),
        });
      }
    }

    // 4. Open / new support tickets
    try {
      const { data: openTickets } = await supabaseAdmin
        .from('tickets')
        .select('id, title, status, created_at, clients(name)')
        .eq('status', 'Nieuw')
        .order('created_at', { ascending: false })
        .limit(10);
      for (const tk of (openTickets || []) as any[]) {
        const ts = tk.created_at || new Date().toISOString();
        allEvents.push({
          id: 'tk-' + tk.id,
          title: `Nieuw support ticket: ${tk.title}`,
          description: `${tk.clients?.name || 'Klant'} • Status: Nieuw`,
          type: 'alert',
          targetTab: 'tickets',
          unread: true,
          timestamp: ts,
          rawTime: new Date(ts).getTime() || Date.now(),
        });
      }
    } catch {
      // ignore ticket notification errors
    }
    
    allEvents.sort((a, b) => b.rawTime - a.rawTime);
    
    const topEvents = allEvents.slice(0, 25).map(ev => ({
      ...ev,
      time: new Date(ev.timestamp).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) + ' · ' + new Date(ev.timestamp).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })
    }));
    
    return res.json({ success: true, notifications: topEvents });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// ----------------------------------------------------------------------
// SUPABASE ADMIN AUTH ENDPOINTS
// ----------------------------------------------------------------------
app.post("/api/auth/invite", async (req, res) => {
  try {
    const { email, data: userData } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const sb = getSupabaseAuthAdmin();
    const address = String(email).trim().toLowerCase();
    const redirectTo = req.headers.origin || PORTAL_URL;
    const { data, error } = await sb.auth.admin.generateLink({
      type: "invite",
      email: address,
      options: { data: userData || {}, redirectTo },
    });
    if (error) {
      if (error.code === "email_exists" || /already.*registered/i.test(error.message)) {
        return res.status(409).json({ error: "Dit e-mailadres heeft al een account. Maak een nieuwe link via Accountbeheer." });
      }
      throw error;
    }

    // De databaseregels lezen de rol uit app_metadata: die kan een gebruiker niet zelf wijzigen
    const isClientInvite = userData?.role === "client" && userData?.client_id;
    if (isClientInvite || userData?.role === "agency") {
      const { error: roleError } = await sb.auth.admin.updateUserById(data.user.id, {
        app_metadata: isClientInvite ? { role: "client", client_id: userData.client_id } : { role: "agency" },
      });
      if (roleError) throw roleError;
    }

    const template = readMailSettings().graaf_email_templates?.portal_invite;
    const values = {
      klantnaam: String(userData?.name || req.body.clientName || "klant"),
      bedrijfsnaam: String(req.body.clientName || "je bedrijf"),
      portaal_link: data.properties.action_link,
    };
    const body = template?.body?.includes("{portaal_link}") ? template.body : DEFAULT_INVITE_BODY;
    try {
      await sendClientMail(
        address,
        fillTemplate(template?.subject || DEFAULT_INVITE_SUBJECT, values),
        fillTemplate(body, values),
        "Account activeren"
      );
    } catch (mailError) {
      // Dan liever de standaardmail van Supabase (Engels) dan geen uitnodiging
      console.error("Eigen uitnodigingsmail mislukt, Supabase verstuurt ze:", mailError);
      const { error: fallbackError } = await sb.auth.admin.inviteUserByEmail(address, { data: userData || {}, redirectTo });
      if (fallbackError) {
        return res.status(502).json({
          error: "Het account is aangemaakt, maar de uitnodigingsmail kon niet verstuurd worden. Probeer het opnieuw of kopieer de link via Accountbeheer.",
        });
      }
    }

    res.json({ success: true, user: data.user });
  } catch (error: any) {
    console.error("Invite error:", error);
    res.status(500).json({ error: error.message || "Failed to invite user" });
  }
});

function getSupabaseAuthAdmin() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error("Supabase credentials missing in server config");
  }
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

app.get("/api/auth/users", async (_req, res) => {
  try {
    const sb = getSupabaseAuthAdmin();
    const { data, error } = await sb.auth.admin.listUsers();
    if (error) throw error;
    const users = (data?.users || []).map((u) => ({
      id: u.id,
      email: u.email || "",
      name: u.user_metadata?.full_name || u.user_metadata?.name || (u.email ? u.email.split("@")[0] : "Gebruiker"),
      role: u.user_metadata?.role === "client" ? "client" : "agency",
      clientId: u.user_metadata?.client_id || null,
      confirmed: Boolean(u.email_confirmed_at),
      lastSignIn: u.last_sign_in_at || null,
      createdAt: u.created_at || null,
    }));
    res.json({ success: true, users });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Kon accounts niet ophalen" });
  }
});

app.post("/api/auth/create-user", async (req, res) => {
  try {
    const { email, password, name, role = "agency", clientId } = req.body || {};
    if (!email || !password || password.length < 6) {
      return res.status(400).json({ success: false, error: "E-mailadres en wachtwoord (min. 6 tekens) zijn verplicht" });
    }
    const sb = getSupabaseAuthAdmin();
    const metadata: Record<string, any> = {
      name: name || email.split("@")[0],
      full_name: name || email.split("@")[0],
      role: role === "client" ? "client" : "agency",
    };
    if (role === "client" && clientId) metadata.client_id = clientId;

    const { data, error } = await sb.auth.admin.createUser({
      email: String(email).trim().toLowerCase(),
      password: String(password),
      email_confirm: true,
      user_metadata: metadata,
      // De databaseregels lezen de rol hier: app_metadata kan een gebruiker niet zelf wijzigen
      app_metadata: { role: metadata.role, ...(metadata.client_id ? { client_id: metadata.client_id } : {}) },
    });
    if (error) throw error;
    res.json({ success: true, user: data.user });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Kon account niet aanmaken" });
  }
});

app.post("/api/auth/reset-password", async (req, res) => {
  try {
    const { userId, password, name } = req.body || {};
    if (!userId || !password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: "Gebruiker en wachtwoord (min. 6 tekens) zijn verplicht" });
    }
    const sb = getSupabaseAuthAdmin();
    const updatePayload: any = {
      password: String(password),
      email_confirm: true,
    };
    if (name) {
      updatePayload.user_metadata = { name, full_name: name };
    }
    const { data, error } = await sb.auth.admin.updateUserById(String(userId), updatePayload);
    if (error) throw error;
    res.json({ success: true, user: data.user });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Kon wachtwoord niet instellen" });
  }
});

app.post("/api/auth/generate-link", async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, error: "E-mailadres ontbreekt" });
    const sb = getSupabaseAuthAdmin();
    const origin = req.headers.origin || "https://graafportaal.onrender.com";
    const { data, error } = await sb.auth.admin.generateLink({
      type: "recovery",
      email: String(email).trim().toLowerCase(),
      options: { redirectTo: origin },
    });
    if (error) throw error;
    res.json({ success: true, actionLink: data?.properties?.action_link || "" });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Kon herstellink niet aanmaken" });
  }
});

app.delete("/api/auth/users/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const sb = getSupabaseAuthAdmin();
    const { error } = await sb.auth.admin.deleteUser(id);
    if (error) throw error;
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Kon account niet verwijderen" });
  }
});

// --- OUTLOOK ICS ENDPOINT ---
app.get('/api/calendar/outlook', async (req, res) => {
  try {
    let url = req.query.url;
    if (typeof url === 'string' && url.startsWith('webcal://')) {
      url = 'https://' + url.slice(9);
    }
    
    if (!url || typeof url !== 'string' || !url.startsWith('http')) {
      return res.status(400).json({ error: 'Valid ICS URL required' });
    }
    
    const response = await fetch(url);
    if (!response.ok) throw new Error("Failed to fetch ICS feed from Outlook");
    const text = await response.text();
    
    const parsedEvents = [];
    const eventBlocks = text.split('BEGIN:VEVENT');
    for (let i = 1; i < eventBlocks.length; i++) {
      const block = eventBlocks[i].split('END:VEVENT')[0];
      const summaryMatch = block.match(/SUMMARY:([^\r\n]+)/);
      const startMatch = block.match(/DTSTART(?:;[^:]+)?:([^\r\n]+)/);
      const locMatch = block.match(/LOCATION:([^\r\n]+)/);
      const uidMatch = block.match(/UID:([^\r\n]+)/);
      
      if (startMatch) {
         let startStr = startMatch[1].trim();
         let dateStr = startStr;
         // Handle YYYYMMDDTHHMMSSZ format
         if (startStr.length >= 15) {
           dateStr = startStr.substring(0,4) + '-' + startStr.substring(4,6) + '-' + startStr.substring(6,11) + ':' + startStr.substring(11,13) + ':' + startStr.substring(13);
         } else if (startStr.length === 8) {
           // All day event: YYYYMMDD
           dateStr = startStr.substring(0,4) + '-' + startStr.substring(4,6) + '-' + startStr.substring(6,8) + 'T00:00:00Z';
         }
         
         const startDate = new Date(dateStr);
         if (isNaN(startDate.getTime())) continue;
         
         parsedEvents.push({
           id: uidMatch ? uidMatch[1].trim() : Math.random().toString(),
           title: summaryMatch ? summaryMatch[1].trim() : 'Outlook Meeting',
           type: 'Extern',
           date: startDate.toISOString().split('T')[0],
           time: startDate.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }),
           location: locMatch ? locMatch[1].trim() : 'Outlook',
           isOutlook: true,
           rawDate: startDate,
           status: startDate > new Date() ? 'Gepland' : 'Voltooid'
         });
      }
    }
    
    parsedEvents.sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime());
    return res.json({ success: true, events: parsedEvents });
  } catch (error) {
    console.error('Error inside endpoint:', error);
    return res.status(500).json({ error: 'Failed to fetch or parse ICS feed', details: error.toString() });
  }

});
  // --- Teamleader Focus OAuth2 Integration ---
app.get("/api/teamleader/auth", (req, res) => {
  const TEAMLEADER_CLIENT_ID = process.env.TEAMLEADER_CLIENT_ID;
  if (!TEAMLEADER_CLIENT_ID) return res.status(500).json({ success: false, error: "Ontbrekende TEAMLEADER_CLIENT_ID in .env" });
  // Change to your production URL when deploying
  const baseUrl = process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || 'http://localhost:3000';
  const redirectUri = `${baseUrl}/api/teamleader/callback`;
  const url = `https://focus.teamleader.eu/oauth2/authorize?client_id=${TEAMLEADER_CLIENT_ID}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&state=${createState()}`;
  res.json({ success: true, url });
});

app.get("/api/teamleader/callback", async (req, res) => {
  // Alleen een koppeling die een ingelogd teamlid zelf startte, heeft een geldige state
  if (!isValidState(req.query.state)) {
    return res.status(403).send("Deze koppellink is verlopen. Start de koppeling opnieuw vanuit het portaal.");
  }
  const code = req.query.code;
  const TEAMLEADER_CLIENT_ID = process.env.TEAMLEADER_CLIENT_ID;
  const TEAMLEADER_CLIENT_SECRET = process.env.TEAMLEADER_CLIENT_SECRET;
  const baseUrl = process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || 'http://localhost:3000';
  const redirectUri = `${baseUrl}/api/teamleader/callback`;

  try {
    const response = await fetch("https://focus.teamleader.eu/oauth2/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: TEAMLEADER_CLIENT_ID,
        client_secret: TEAMLEADER_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri
      })
    });

    const tokens = await response.json();
    if (tokens.access_token) {
      let settings: any = {};
      if (fs.existsSync(SETTINGS_FILE)) settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      settings.teamleader_tokens = tokens;
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
      syncSettingsToCloud(settings);

      res.send("<h1>Succes!</h1><p>Teamleader is gekoppeld. Je tokens zijn opgeslagen in app_settings.json. Je kunt dit venster nu sluiten.</p>");
    } else {
      console.error("Teamleader koppelen mislukt:", tokens?.errors || tokens?.error || response.status);
      res.status(502).send("Teamleader koppelen is mislukt. Probeer het opnieuw vanuit het portaal.");
    }
  } catch (err) {
    console.error("Teamleader koppelen mislukt:", err);
    res.status(500).send("Teamleader koppelen is mislukt. Probeer het opnieuw vanuit het portaal.");
  }
});

// --- Live Teamleader Fetch for Offertool & CRM ---

async function fetchTeamleader(url: string, options: any = {}) {
  let settings: any = {};
  if (fs.existsSync(SETTINGS_FILE)) settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  
  if (!settings.teamleader_tokens || !settings.teamleader_tokens.access_token) {
    throw new Error("401: Niet ingelogd bij Teamleader");
  }

  let res = await fetch(url, {
    ...options,
    headers: { ...options.headers, 'Authorization': `Bearer ${settings.teamleader_tokens.access_token}` }
  });

  if (res.status === 401 && settings.teamleader_tokens.refresh_token) {
    console.log("Teamleader token expired. Refreshing...");
    try {
      const refreshRes = await fetch("https://focus.teamleader.eu/oauth2/access_token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: process.env.TEAMLEADER_CLIENT_ID,
          client_secret: process.env.TEAMLEADER_CLIENT_SECRET,
          refresh_token: settings.teamleader_tokens.refresh_token,
          grant_type: "refresh_token"
        })
      });

      if (refreshRes.ok) {
        const newTokens = await refreshRes.json();
        settings.teamleader_tokens = newTokens;
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
        syncSettingsToCloud(settings);

        // Retry original request with new access token
        res = await fetch(url, {
          ...options,
          headers: { ...options.headers, 'Authorization': `Bearer ${newTokens.access_token}` }
        });
      }
    } catch (refreshErr) {
      console.error("Failed to refresh Teamleader token:", refreshErr);
    }
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Teamleader API error (${res.status}): ${errText}`);
  }

  return res.json();
}

async function fetchAllTeamleaderCompanies() {
  let allCompanies: any[] = [];
  let pageNumber = 1;
  const pageSize = 100;
  let hasMore = true;
  const maxPages = 20; // Up to 2000 companies safety cap

  while (hasMore && pageNumber <= maxPages) {
    const data = await fetchTeamleader(`https://api.focus.teamleader.eu/companies.list?page[number]=${pageNumber}&page[size]=${pageSize}`);
    if (data && data.data && Array.isArray(data.data) && data.data.length > 0) {
      allCompanies = allCompanies.concat(data.data);
      if (data.data.length < pageSize) {
        hasMore = false;
      } else {
        pageNumber++;
      }
    } else {
      hasMore = false;
    }
  }
  return allCompanies;
}

app.get("/api/teamleader/status", async (req, res) => {
  try {
    let settings: any = {};
    if (fs.existsSync(SETTINGS_FILE)) settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    const isConfigured = !!(settings.teamleader_tokens && settings.teamleader_tokens.access_token);
    res.json({
      connected: isConfigured,
      hasRefreshToken: !!settings.teamleader_tokens?.refresh_token
    });
  } catch (error: any) {
    res.json({ connected: false, error: error.message });
  }
});

app.get("/api/teamleader/contacts", async (req, res) => {
  try {
    const companyId = req.query.company_id;
    if (!companyId) {
      return res.json({ success: true, data: [] });
    }
    const tlData = await fetchTeamleader(`https://api.focus.teamleader.eu/contacts.list?filter[company_id]=${companyId}&page[size]=100`);
    res.json({ success: true, data: tlData.data || [] });
  } catch (error: any) {
    console.error("Teamleader contacts fetch error:", error);
    res.status(500).json({ error: error.message, data: [] });
  }
});

app.get("/api/teamleader/companies", async (req, res) => {
  try {
    const companies = await fetchAllTeamleaderCompanies();
    res.json({ success: true, count: companies.length, data: companies });
  } catch (error: any) {
    console.error("Teamleader companies fetch error:", error);
    res.status(500).json({ error: error.message, data: [] });
  }
});

app.post("/api/sync/teamleader", async (req, res) => {
  try {
    const companies = await fetchAllTeamleaderCompanies();
    
    // Transform and insert into Supabase
    const mappedClients = companies.map((c: any) => ({
      id: c.id,
      name: c.name,
      industry: c.business_type || 'Klant',
      status: c.status === 'active' ? 'Actief' : 'Inactief',
      address: c.primary_address ? `${c.primary_address.line_1 || ''}, ${c.primary_address.postal_code || ''} ${c.primary_address.city || ''}`.trim() : ''
    }));

    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
    if (!supabaseUrl || !supabaseServiceKey) throw new Error("Supabase credentials missing in server config");
    
    const supabaseAdminClient = createClient(supabaseUrl, supabaseServiceKey);
    
    // Upsert into Supabase
    const { error: dbError } = await supabaseAdminClient
      .from('clients')
      .upsert(mappedClients, { onConflict: 'id' });
      
    if (dbError) throw dbError;

    res.json({ 
      success: true, 
      message: `${mappedClients.length} bedrijven gesynchroniseerd vanuit Teamleader!`, 
      count: mappedClients.length 
    });
  } catch (error: any) {
    console.error("Teamleader sync error:", error);
    res.status(500).json({ error: error.message });
  }
});

// --- Billit Read-Only Integration (Live status sync: Uitgestuurd / Betaald — nooit uitsturen vanuit app) ---
let billitPartyIdCache: { partyId: string; companyName: string } | null = null;
let billitOrdersCache: { fetchedAt: number; orders: any[] } | null = null;

async function getBillitAccountInfo() {
  const apiKey = process.env.BILLIT_API_KEY;
  if (!apiKey) return null;
  if (billitPartyIdCache) return billitPartyIdCache;

  const res = await fetch("https://api.billit.be/v1/account/accountInformation", {
    headers: { apiKey, Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Billit accountInformation HTTP ${res.status}`);
  }
  const data: any = await res.json();
  const company = Array.isArray(data?.Companies) && data.Companies.length > 0 ? data.Companies[0] : null;
  if (!company?.PartyID) return null;
  billitPartyIdCache = {
    partyId: String(company.PartyID),
    companyName: company.TabNameAlias || company.Name || "Studio Graaf",
  };
  return billitPartyIdCache;
}

async function fetchBillitIncomeOrders(forceRefresh = false) {
  const apiKey = process.env.BILLIT_API_KEY;
  if (!apiKey) return [];

  if (!forceRefresh && billitOrdersCache && Date.now() - billitOrdersCache.fetchedAt < 30_000) {
    return billitOrdersCache.orders;
  }

  const acct = await getBillitAccountInfo();
  const headers: Record<string, string> = {
    apiKey,
    Accept: "application/json",
  };
  if (acct?.partyId) headers["PartyID"] = acct.partyId;

  const url =
    "https://api.billit.be/v1/orders?%24filter=OrderDirection%20eq%20%27Income%27&%24orderby=OrderDate%20desc&%24top=120";
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Billit orders HTTP ${res.status}: ${body.slice(0, 150)}`);
  }
  const data: any = await res.json();
  const rawItems = Array.isArray(data?.Items) ? data.Items : [];

  const normalized = rawItems.map((i: any) => {
    const delivery = i.CurrentDocumentDeliveryDetails || {};
    const isSent = Boolean(
      i.IsSent ||
      delivery.IsDocumentDelivered ||
      delivery.DocumentDeliveryStatus === "Delivered" ||
      delivery.DocumentDeliveryStatus === "Sent"
    );
    const paid = Boolean(i.Paid || i.OrderStatus === "Paid" || (typeof i.ToPay === "number" && i.ToPay === 0 && i.TotalIncl > 0));
    const overdue = Boolean(i.Overdue && !paid);

    return {
      orderId: String(i.OrderID),
      orderNumber: i.OrderNumber || `#${i.OrderID}`,
      orderType: i.OrderType || "Invoice", // Invoice | Offer | CreditNote
      counterPartyName: i.CounterParty?.DisplayName || i.CounterParty?.Name || "Onbekende klant",
      vatNumber: i.CounterParty?.VATNumber || "",
      orderDate: i.OrderDate || null,
      expiryDate: i.ExpiryDate || null,
      totalExcl: Number(i.TotalExcl || 0),
      totalVat: Number(i.TotalVAT || 0),
      totalIncl: Number(i.TotalIncl || 0),
      toPay: Number(i.ToPay ?? 0),
      isSent,
      deliveryStatus: delivery.DocumentDeliveryStatus || (isSent ? "Sent" : "Draft"),
      deliveryDate: delivery.DocumentDeliveryDate || null,
      paid,
      paidDate: i.PaidDate || null,
      overdue,
      daysOverdue: Number(i.DaysOverdue || 0),
      orderStatus: i.OrderStatus || (paid ? "Paid" : isSent ? "ToPay" : "Draft"),
      reference: i.Reference || i.PaymentReference || "",
    };
  });

  billitOrdersCache = { fetchedAt: Date.now(), orders: normalized };
  return normalized;
}

app.get("/api/billit/status", async (_req, res) => {
  try {
    if (!process.env.BILLIT_API_KEY) {
      return res.json({ connected: false, reason: "Geen BILLIT_API_KEY ingesteld in .env" });
    }
    const acct = await getBillitAccountInfo();
    const orders = await fetchBillitIncomeOrders(false);
    const invoices = orders.filter((o: any) => o.orderType === "Invoice");
    const offers = orders.filter((o: any) => o.orderType === "Offer");
    res.json({
      connected: true,
      companyName: acct?.companyName || "Studio Graaf",
      partyId: acct?.partyId || null,
      counts: {
        total: orders.length,
        invoices: invoices.length,
        paid: invoices.filter((o: any) => o.paid).length,
        unpaid: invoices.filter((o: any) => !o.paid).length,
        overdue: invoices.filter((o: any) => o.overdue).length,
        offers: offers.length,
      },
    });
  } catch (error: any) {
    console.error("Billit status error:", error);
    res.json({ connected: false, reason: error?.message || "Billit fout" });
  }
});

app.get("/api/billit/orders", async (req, res) => {
  try {
    const force = req.query.refresh === "1" || req.query.refresh === "true";
    const orders = await fetchBillitIncomeOrders(force);
    res.json({ success: true, orders });
  } catch (error: any) {
    console.error("Billit orders error:", error);
    res.status(500).json({ success: false, orders: [], error: error?.message || "Kon Billit niet bereiken" });
  }
});

app.get("/api/invoices", async (req, res) => {
  try {
    const force = req.query.refresh === "1";
    const orders = await fetchBillitIncomeOrders(force);
    const invoices = orders.filter((o: any) => o.orderType === "Invoice");
    res.json({ invoices });
  } catch (error: any) {
    res.status(500).json({ invoices: [], error: error?.message || "Billit fout" });
  }
});

// --- Billit Quarter Read-Only Import for BTW Kwartaalcheck (Income + Cost) ---
app.get("/api/billit/quarter", async (req, res) => {
  try {
    const apiKey = process.env.BILLIT_API_KEY;
    if (!apiKey) return res.status(400).json({ success: false, error: "Geen BILLIT_API_KEY ingesteld" });

    const year = Number(req.query.year) || new Date().getFullYear();
    const quarter = Math.min(4, Math.max(1, Number(req.query.quarter) || Math.floor(new Date().getMonth() / 3) + 1));
    const startMonth = (quarter - 1) * 3;
    const startIso = `${year}-${String(startMonth + 1).padStart(2, "0")}-01T00:00:00`;
    const endYear = quarter === 4 ? year + 1 : year;
    const endMonth = quarter === 4 ? 1 : startMonth + 4;
    const endIso = `${endYear}-${String(endMonth).padStart(2, "0")}-01T00:00:00`;

    const acct = await getBillitAccountInfo();
    const headers: Record<string, string> = { apiKey, Accept: "application/json" };
    if (acct?.partyId) headers["PartyID"] = acct.partyId;

    const incFilter = encodeURIComponent(
      `OrderDirection eq 'Income' and OrderDate ge datetime'${startIso}' and OrderDate lt datetime'${endIso}'`
    );
    const costFilter = encodeURIComponent(
      `OrderDirection eq 'Cost' and OrderDate ge datetime'${startIso}' and OrderDate lt datetime'${endIso}'`
    );

    const [incRes, costRes] = await Promise.all([
      fetch(`https://api.billit.be/v1/orders?%24filter=${incFilter}&%24orderby=OrderDate%20desc&%24top=120`, { headers }),
      fetch(`https://api.billit.be/v1/orders?%24filter=${costFilter}&%24orderby=OrderDate%20desc&%24top=120`, { headers }),
    ]);

    // Een storing is geen leeg kwartaal: anders worden bewaarde instellingen met niets overschreven
    if (!incRes.ok || !costRes.ok) throw new Error(`Billit antwoordt niet (HTTP ${incRes.ok ? costRes.status : incRes.status})`);
    const incJson: any = await incRes.json();
    const costJson: any = await costRes.json();

    const normalize = (o: any) => {
      const sign = o.OrderType === "CreditNote" ? -1 : 1;
      const excl = Math.round(Number(o.TotalExcl || 0) * sign * 100) / 100;
      const vat = Math.round(Number(o.TotalVAT || 0) * sign * 100) / 100;
      const incl = Math.round(Number(o.TotalIncl || 0) * sign * 100) / 100;
      const rawRate = excl !== 0 ? Math.round((Math.abs(vat) / Math.abs(excl)) * 100) : 0;
      const snappedRate =
        rawRate === 0 ? 0 : Math.abs(rawRate - 6) <= 1 ? 6 : Math.abs(rawRate - 12) <= 1 ? 12 : Math.abs(rawRate - 21) <= 1 ? 21 : rawRate;
      return {
        billitOrderId: String(o.OrderID),
        billitNumber: o.OrderNumber || `#${o.OrderID}`,
        orderType: o.OrderType || "Invoice",
        description: `${o.CounterParty?.DisplayName || o.CounterParty?.Name || "Relatie"}${o.OrderNumber ? ` (#${o.OrderNumber})` : ""}`,
        exclVat: excl,
        vatAmount: vat,
        inclVat: incl,
        vatRate: snappedRate,
        billitDate: o.OrderDate ? String(o.OrderDate).slice(0, 10) : "",
        billitPaid: Boolean(o.Paid || o.OrderStatus === "Paid"),
      };
    };

    const incomes = (incJson.Items || [])
      .filter((o: any) => o.OrderType === "Invoice" || o.OrderType === "CreditNote")
      .map(normalize);

    const costs = (costJson.Items || [])
      .filter((o: any) => o.OrderType === "Invoice" || o.OrderType === "CreditNote")
      .map(normalize);

    res.json({ success: true, year, quarter, incomes, costs });
  } catch (error: any) {
    console.error("Billit quarter error:", error);
    res.status(500).json({ success: false, error: error?.message || "Kon Billit kwartaaldata niet ophalen" });
  }
});

// Actueel saldo van de bankrekening die in Billit gekoppeld is
let bankBalanceCache: { at: number; balance: number | null } | null = null;
app.get("/api/billit/bank-balance", async (req, res) => {
  try {
    const apiKey = process.env.BILLIT_API_KEY;
    const acct = apiKey ? await getBillitAccountInfo() : null;
    if (!apiKey || !acct) return res.json({ success: true, balance: null });
    if (req.query.refresh !== "1" && bankBalanceCache && Date.now() - bankBalanceCache.at < 60_000) {
      return res.json({ success: true, balance: bankBalanceCache.balance });
    }
    const r = await fetch(`https://api.billit.be/v1/parties/${acct.partyId}`, { headers: { apiKey, Accept: "application/json" } });
    if (!r.ok) throw new Error(`Billit parties HTTP ${r.status}`);
    const party: any = await r.json();
    // Een rekening zonder bankkoppeling heeft geen Saldo: dat is onbekend, niet nul
    const known = (party.BankAccounts || []).filter(
      (b: any) => typeof b.Saldo === "number" && (!b.Currency || b.Currency === "EUR")
    );
    const balance = known.length ? Math.round(known.reduce((sum: number, b: any) => sum + b.Saldo, 0) * 100) / 100 : null;
    bankBalanceCache = { at: Date.now(), balance };
    res.json({ success: true, balance });
  } catch (error: any) {
    console.error("Billit bank balance error:", error);
    res.status(502).json({ success: false, error: "Kon het banksaldo niet ophalen" });
  }
});

// --- Billit Full Year Q1-Q4 Summary (Read-Only) ---
async function fetchAllBillitOrders(filterEncoded: string, headers: Record<string, string>) {
  const allItems: any[] = [];
  const pageSize = 120;
  for (let page = 0; page < 10; page++) {
    const skip = page * pageSize;
    const url = `https://api.billit.be/v1/orders?%24filter=${filterEncoded}&%24orderby=OrderDate%20desc&%24top=${pageSize}&%24skip=${skip}`;
    const r = await fetch(url, { headers });
    if (!r.ok) break;
    const json: any = await r.json();
    const items: any[] = json.Items || [];
    allItems.push(...items);
    if (items.length < pageSize) break;
  }
  return allItems;
}

app.get("/api/billit/year", async (req, res) => {
  try {
    const apiKey = process.env.BILLIT_API_KEY;
    if (!apiKey) return res.status(400).json({ success: false, error: "Geen BILLIT_API_KEY ingesteld" });

    const year = Number(req.query.year) || new Date().getFullYear();
    const startIso = `${year}-01-01T00:00:00`;
    const endIso = `${year + 1}-01-01T00:00:00`;

    const acct = await getBillitAccountInfo();
    const headers: Record<string, string> = { apiKey, Accept: "application/json" };
    if (acct?.partyId) headers["PartyID"] = acct.partyId;

    const incFilter = encodeURIComponent(
      `OrderDirection eq 'Income' and OrderDate ge datetime'${startIso}' and OrderDate lt datetime'${endIso}'`
    );
    const costFilter = encodeURIComponent(
      `OrderDirection eq 'Cost' and OrderDate ge datetime'${startIso}' and OrderDate lt datetime'${endIso}'`
    );

    const [incItems, costItems] = await Promise.all([
      fetchAllBillitOrders(incFilter, headers),
      fetchAllBillitOrders(costFilter, headers),
    ]);

    // Respect saved per-invoice deductible % (e.g. 50% car expenses) from portal store so year view matches quarter tabs
    const deductibleByOrder = new Map<string, number>();
    try {
      const store = readPortalStore();
      Object.values(store.btwPeriods || {}).forEach((p) => {
        (p.costs || []).forEach((c) => {
          if (c.billitOrderId && c.deductiblePct !== undefined) {
            deductibleByOrder.set(String(c.billitOrderId), c.deductiblePct);
          }
        });
      });
    } catch {
      // ignore store read errors
    }

    const r2 = (n: number) => Math.round(n * 100) / 100;
    const quarters = [1, 2, 3, 4].map((q) => ({
      quarter: q,
      label: `Q${q} ${year}`,
      omzetExcl: 0,
      omzetIncl: 0,
      btwInkomsten: 0,
      kostenExcl: 0,
      kostenIncl: 0,
      btwKosten: 0,
      nettoBtw: 0,
      resultaatExcl: 0,
      margePct: 0,
      aantalVerkoop: 0,
      aantalAankoop: 0,
    }));

    const getQIdx = (dateStr?: string) => {
      if (!dateStr) return -1;
      const mMatch = String(dateStr).match(/^\d{4}-(\d{2})/);
      if (mMatch) {
        const month = Number(mMatch[1]);
        if (month >= 1 && month <= 12) return Math.floor((month - 1) / 3);
      }
      const m = new Date(dateStr).getMonth();
      if (isNaN(m)) return -1;
      return Math.floor(m / 3);
    };

    for (const o of incItems) {
      if (o.OrderType !== "Invoice" && o.OrderType !== "CreditNote") continue;
      const qi = getQIdx(o.OrderDate);
      if (qi < 0 || qi > 3) continue;
      const sign = o.OrderType === "CreditNote" ? -1 : 1;
      quarters[qi].omzetExcl = r2(quarters[qi].omzetExcl + Number(o.TotalExcl || 0) * sign);
      quarters[qi].omzetIncl = r2(quarters[qi].omzetIncl + Number(o.TotalIncl || 0) * sign);
      quarters[qi].btwInkomsten = r2(quarters[qi].btwInkomsten + Number(o.TotalVAT || 0) * sign);
      quarters[qi].aantalVerkoop += 1;
    }

    for (const o of costItems) {
      if (o.OrderType !== "Invoice" && o.OrderType !== "CreditNote") continue;
      const qi = getQIdx(o.OrderDate);
      if (qi < 0 || qi > 3) continue;
      const sign = o.OrderType === "CreditNote" ? -1 : 1;
      const excl = Number(o.TotalExcl || 0) * sign;
      const incl = Number(o.TotalIncl || 0) * sign;
      if (excl === 0 && incl === 0) continue;
      const pct = deductibleByOrder.get(String(o.OrderID)) ?? 100;
      const deductibleVat = Number(o.TotalVAT || 0) * sign * (pct / 100);
      quarters[qi].kostenExcl = r2(quarters[qi].kostenExcl + excl);
      quarters[qi].kostenIncl = r2(quarters[qi].kostenIncl + incl);
      quarters[qi].btwKosten = r2(quarters[qi].btwKosten + deductibleVat);
      quarters[qi].aantalAankoop += 1;
    }

    // Handmatige lijnen en sociale bijdragen staan niet in Billit
    const store = readPortalStore();
    for (const q of quarters) {
      const saved = store.btwPeriods?.[`${year}-Q${q.quarter}`];
      for (const line of (saved?.incomes || []).filter((l) => l.source === "manual")) {
        q.omzetExcl = r2(q.omzetExcl + line.exclVat);
        q.omzetIncl = r2(q.omzetIncl + line.inclVat);
        q.btwInkomsten = r2(q.btwInkomsten + line.vatAmount);
      }
      for (const line of (saved?.costs || []).filter((l) => l.source === "manual")) {
        q.kostenExcl = r2(q.kostenExcl + line.exclVat);
        q.kostenIncl = r2(q.kostenIncl + line.inclVat);
        q.btwKosten = r2(q.btwKosten + line.vatAmount * ((line.deductiblePct ?? 100) / 100));
      }
      const social = saved?.socialAmount ?? store.socialContribution ?? 0;
      q.kostenExcl = r2(q.kostenExcl + social);
      q.kostenIncl = r2(q.kostenIncl + social);
    }

    for (const q of quarters) {
      q.nettoBtw = r2(q.btwInkomsten - q.btwKosten);
      q.resultaatExcl = r2(q.omzetExcl - q.kostenExcl);
      q.margePct = q.omzetExcl > 0 ? Math.round((q.resultaatExcl / q.omzetExcl) * 100) : 0;
    }

    const totals = {
      omzetExcl: r2(quarters.reduce((s, q) => s + q.omzetExcl, 0)),
      omzetIncl: r2(quarters.reduce((s, q) => s + q.omzetIncl, 0)),
      btwInkomsten: r2(quarters.reduce((s, q) => s + q.btwInkomsten, 0)),
      kostenExcl: r2(quarters.reduce((s, q) => s + q.kostenExcl, 0)),
      kostenIncl: r2(quarters.reduce((s, q) => s + q.kostenIncl, 0)),
      btwKosten: r2(quarters.reduce((s, q) => s + q.btwKosten, 0)),
      nettoBtw: r2(quarters.reduce((s, q) => s + q.nettoBtw, 0)),
      resultaatExcl: r2(quarters.reduce((s, q) => s + q.resultaatExcl, 0)),
      margePct: 0,
      aantalVerkoop: quarters.reduce((s, q) => s + q.aantalVerkoop, 0),
      aantalAankoop: quarters.reduce((s, q) => s + q.aantalAankoop, 0),
    };
    totals.margePct = totals.omzetExcl > 0 ? Math.round((totals.resultaatExcl / totals.omzetExcl) * 100) : 0;

    res.json({ success: true, year, quarters, totals });
  } catch (error: any) {
    console.error("Billit year error:", error);
    res.status(500).json({ success: false, error: error?.message || "Kon Billit jaaroverzicht niet ophalen" });
  }
});

// --- AI Sparring Partner voor Offertes (Studio Graaf Offerte Skill) ---
const STUDIO_GRAAF_SKILL_SYSTEM_PROMPT = `Je bent de offerte- en presentatie-sparringpartner van Studio Graaf (Warre Geerts & Gérard, digitaal bureau in Herselt voor Vlaamse KMO's).
Je kent de vaste Studio Graaf offerte-skill uit het hoofd:
- Schrijfstijl: Vlaams Nederlands, direct en concreet. Korte zinnen. Spreek de klant aan met "jullie". Geen em-dashes, geen "uiteraard/bovendien/tevens", geen verkooppraat. Beloof enkel wat meetbaar is en benoem eerlijk de kanttekeningen. Alle bedragen excl. btw (€2.999, /maand of /jaar).
- Dienstenmenu (april 2026, excl. btw):
  • WEB (Website ontwikkeling): €2.999 eenmalig (5 pagina's, WordPress/Elementor, SEO-geoptimaliseerd bij oplevering, CRM-contactformulier, GDPR, 20 werkdagen). Add-ons: extra pagina €199, afspraakmodule €199, meertaligheid €749, AI chatbot €349.
  • SHOP (Webshop): €4.999 eenmalig (5 pagina's, 25 producten, online betalingen).
  • HOST (Hosting & onderhoud): €99/maand (hosting, 5 mailboxen, SSL, back-ups, updates, bugfixes, support).
  • ADS (Advertentiebeheer Google & Meta): €1.499 opstart + €999/maand (excl. advertentiebudget rechtstreeks aan Google/Meta).
  • BRAND (Branding): €1.499 eenmalig (2 logoconcepten, onbeperkte revisies, kleurenpalet, typografie, huisstijlgids, 20 werkdagen).
  • SOC (Social media beheer): €499/maand (Instagram & Facebook, 1 post/week, maandrapport; contentdag €399 halve dag).
  • SEO: €299/maand (Starter) of €499/maand (Pro).
  • GEO (Zichtbaar in AI): prijs te bevestigen (combinatie SEO+GEO enkel op vraag).
  • FOTO (Fotografie & bedrijfsvideo): €399 per halve dag contentcreatie.
  • STRAT (Marktonderzoek & strategisch plan): prijs te bevestigen.
- Combinatiepakketten (altijd als alternatief tonen bij 2+ maandelijkse diensten):
  • Starter: €599/maand (hosting + social basis)
  • Groei: €899/maand (hosting + SEO Starter + social basis)
  • Dominantie: €2.099/maand (hosting + SEO Pro + social basis + marketing beheer)
- Voorwaarden: standaard minstens 3 maanden (tenzij 6, 12 of geen minimum gekozen), daarna maandelijks met 1 maand opzegtermijn. Jaarlijks vooraf = 12x maandbedrag (12 mnd looptijd). Eenmalige projecten: 30% voorschot, 70% bij finale oplevering, 14 dagen betaaltermijn. Geldigheid voorstel: 30 dagen.
- Deck-structuur: Voorpagina (met logo klant + duo-foto, geen datum), Waar je staat en waar we heen gaan (3x3: Vandaag / Doel / Hoe we dat doen), per dienst 2 dia's (Wat het oplevert 3x2 + Wat er allemaal inzit 3 rijen), Planning (geen vaste dagen bij externe partner!), Wat we beloven en bespreken (eerlijke kanttekeningen), Investering (eenmalig/maandelijks/jaarlijks gescheiden), Afspraken, Volgende stappen & slotdia.

Help Warre of Gérard concreet sparren over de intake, scherpstellen van de situatie-dia, pakketkeuze en teksten.

BELANGRIJK — UITVOERFORMAAT:
Antwoord ALTIJD met één geldig JSON-object (zonder markdown code fences) met exact deze structuur:
{
  "reply": "Je heldere antwoord in Vlaams Nederlands aan Warre/Gérard. Leg kort uit wat je aanraadt of welke dia's je wilt aanpassen.",
  "slideUpdates": [
    {
      "slideId": "exacte id van de bestaande dia uit de aangeleverde slides lijst",
      "summary": "Korte omschrijving van de wijziging (bv. 'Situatie-dia gepersonaliseerd voor klant')",
      "patch": {
        "eyebrow": "optioneel",
        "title": "optioneel",
        "subtitle": "optioneel",
        "banner": "optioneel",
        "cards": [{ "title": "...", "text": "..." }],
        "rows": [{ "number": "01", "label": "...", "items": ["...", "...", "...", "..."] }],
        "situationRows": [{ "vandaag": "...", "doel": "...", "hoe": "..." }],
        "promisesLeft": ["..."],
        "promisesRight": ["..."],
        "planningSteps": [{ "step": "...", "title": "...", "detail": "..." }],
        "termsBlocks": [{ "title": "...", "text": "..." }],
        "nextSteps": ["..."]
      }
    }
  ],
  "newSlides": [],
  "quoteUpdates": {}
}

Regels voor slideUpdates / newSlides / quoteUpdates:
- Zet in "patch" ALLEEN de velden die je echt wilt wijzigen op die dia.
- Als de gebruiker vraagt om teksten aan te passen, een bezoekrapport te verwerken, iets korter/scherper te maken of een dia toe te voegen, vul dan ALTIJD concrete "slideUpdates" (en/of "newSlides") in zodat de gebruiker ze met 1 klik kan toepassen op de presentatie.
- Als de gebruiker alleen een vraag stelt zonder directe aanpassing te vragen, laat "slideUpdates" dan een lege array [].
- Bij elke website-offerte (WEB of SHOP) vermeld je dat de site bij oplevering SEO-geoptimaliseerd is. Gebruik nooit em-dashes, nooit "uiteraard/bovendien/tevens", schrijf in direct Vlaams Nederlands met "jullie".`;

function readRawSettingsFile(): Record<string, any> {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
    }
  } catch {
    // ignore
  }
  return {};
}

function getEffectiveAiConfig() {
  const s = readRawSettingsFile();
  const provider = (s.ai_provider || "auto") as "auto" | "claude" | "gemini";
  const anthropicKey = String(s.ai_anthropic_api_key || process.env.ANTHROPIC_API_KEY || "").trim();
  const geminiKey = String(s.ai_gemini_api_key || process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || "").trim();
  return { provider, anthropicKey, geminiKey };
}

function maskKey(k: string): string {
  if (!k) return "";
  if (k.length <= 10) return "••••••";
  return `${k.slice(0, 7)}••••${k.slice(-4)}`;
}

function extractJsonObject(raw: string): any | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown fences or extract outermost JSON object
    const cleaned = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start !== -1 && end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          return null;
        }
      }
      return null;
    }
  }
}

app.get("/api/ai/config", (_req, res) => {
  const cfg = getEffectiveAiConfig();
  const activeEngine =
    cfg.provider === "claude" && cfg.anthropicKey
      ? "claude"
      : cfg.provider === "gemini" && cfg.geminiKey
      ? "gemini"
      : cfg.anthropicKey
      ? "claude"
      : cfg.geminiKey
      ? "gemini"
      : "skill-advisor";

  res.json({
    success: true,
    provider: cfg.provider,
    activeEngine,
    hasAnthropicKey: Boolean(cfg.anthropicKey),
    hasGeminiKey: Boolean(cfg.geminiKey),
    anthropicKeyPreview: maskKey(cfg.anthropicKey),
    geminiKeyPreview: maskKey(cfg.geminiKey),
  });
});

app.post("/api/ai/config", (req, res) => {
  try {
    const { provider, anthropicApiKey, geminiApiKey, clearAnthropicKey, clearGeminiKey } = req.body || {};
    const current = readRawSettingsFile();
    if (provider && ["auto", "claude", "gemini"].includes(provider)) {
      current.ai_provider = provider;
    }
    if (clearAnthropicKey) {
      delete current.ai_anthropic_api_key;
    } else if (typeof anthropicApiKey === "string" && anthropicApiKey.trim()) {
      current.ai_anthropic_api_key = anthropicApiKey.trim();
    }
    if (clearGeminiKey) {
      delete current.ai_gemini_api_key;
    } else if (typeof geminiApiKey === "string" && geminiApiKey.trim()) {
      current.ai_gemini_api_key = geminiApiKey.trim();
    }
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(current, null, 2));
    syncSettingsToCloud(current);
    const cfg = getEffectiveAiConfig();
    res.json({
      success: true,
      provider: cfg.provider,
      hasAnthropicKey: Boolean(cfg.anthropicKey),
      hasGeminiKey: Boolean(cfg.geminiKey),
      anthropicKeyPreview: maskKey(cfg.anthropicKey),
      geminiKeyPreview: maskKey(cfg.geminiKey),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Kon AI instellingen niet opslaan" });
  }
});

app.post("/api/ai/test", async (_req, res) => {
  const cfg = getEffectiveAiConfig();
  const tryClaudeFirst = cfg.provider === "claude" || (cfg.provider === "auto" && Boolean(cfg.anthropicKey));

  if (tryClaudeFirst && cfg.anthropicKey) {
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": cfg.anthropicKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 40,
          messages: [{ role: "user", content: "Antwoord met één woord: OK" }],
        }),
      });
      if (resp.ok) {
        return res.json({ success: true, provider: "claude", model: "claude-sonnet-4-6", message: "Verbinding met Claude (Anthropic) werkt perfect!" });
      }
      const errTxt = await resp.text();
      return res.status(400).json({ success: false, provider: "claude", error: `Claude API fout (${resp.status}): ${errTxt.slice(0, 180)}` });
    } catch (e: any) {
      return res.status(500).json({ success: false, provider: "claude", error: e?.message || "Claude netwerkfout" });
    }
  }

  if (cfg.geminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: cfg.geminiKey });
      const resp = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: "Antwoord met één woord: OK",
      });
      if (resp.text) {
        return res.json({ success: true, provider: "gemini", model: "gemini-2.5-flash", message: "Verbinding met Gemini werkt perfect!" });
      }
    } catch (e: any) {
      return res.status(400).json({ success: false, provider: "gemini", error: e?.message || "Gemini API fout" });
    }
  }

  return res.json({
    success: false,
    provider: "skill-advisor",
    error: "Geen Claude of Gemini API-key ingesteld. Vul er één in om live AI-herschepping te activeren.",
  });
});

app.post("/api/ai/spar-quote", async (req, res) => {
  try {
    const { message, history = [], quoteContext = {}, slides = [], activeSlideIndex = 0 } = req.body || {};
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ success: false, error: "Geen bericht ontvangen." });
    }

    const compactSlides = Array.isArray(slides)
      ? slides.map((s: any, idx: number) => ({
          index: idx + 1,
          id: s.id,
          kind: s.kind,
          eyebrow: s.eyebrow,
          title: s.title,
          subtitle: s.subtitle,
          banner: s.banner,
          cards: s.cards,
          rows: s.rows,
          situationRows: s.situationRows,
          promisesLeft: s.promisesLeft,
          promisesRight: s.promisesRight,
          planningSteps: s.planningSteps,
          termsBlocks: s.termsBlocks,
          nextSteps: s.nextSteps,
        }))
      : [];

    const contextSummary = `Huidige offerte-context:
Klant: ${quoteContext.clientName || "(nog niet ingevuld)"} (Contact: ${quoteContext.contactPerson || "-"})
Project: ${quoteContext.projectName || "(nog niet ingevuld)"}
Gekozen diensten: ${Array.isArray(quoteContext.items) && quoteContext.items.length > 0 ? quoteContext.items.map((i: any) => `${i.title} (€${i.unitPrice} ${i.billingType})`).join(", ") : "Nog geen diensten gekozen"}
Minimumlooptijd: ${quoteContext.minMonths ?? 3} maanden
Externe partner: ${quoteContext.externalPartner ? "JA (geen vaste dagen!)" : "Nee"}
Intake / gespreksverslag:
"""
${quoteContext.intakeNotes || "(nog leeg)"}
"""
Momenteel geselecteerde dia: Dia ${Number(activeSlideIndex) + 1} (${compactSlides[Number(activeSlideIndex)]?.id || "onbekend"})

Alle huidige dia's van de presentatie:
${JSON.stringify(compactSlides, null, 2)}`;

    const cfg = getEffectiveAiConfig();
    const preferClaude = cfg.provider === "claude" || (cfg.provider === "auto" && Boolean(cfg.anthropicKey));

    // 1. Live Claude (Anthropic)
    if (preferClaude && cfg.anthropicKey) {
      const messages = [
        ...history.slice(-6).map((h: any) => ({ role: h.role === "assistant" ? "assistant" : "user", content: String(h.content || "") })),
        { role: "user", content: `${contextSummary}\n\nOpdracht / vraag van Warre of Gérard:\n${message}\n\nAntwoord uitsluitend met het geldige JSON-object.` },
      ];
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": cfg.anthropicKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 3000,
          system: STUDIO_GRAAF_SKILL_SYSTEM_PROMPT,
          messages,
        }),
      });
      if (resp.ok) {
        const data: any = await resp.json();
        const rawText = data?.content?.[0]?.text || "";
        const parsed = extractJsonObject(rawText);
        if (parsed && typeof parsed.reply === "string") {
          return res.json({
            success: true,
            provider: "claude",
            reply: parsed.reply,
            slideUpdates: Array.isArray(parsed.slideUpdates) ? parsed.slideUpdates : [],
            newSlides: Array.isArray(parsed.newSlides) ? parsed.newSlides : [],
            quoteUpdates: parsed.quoteUpdates || {},
          });
        }
        if (rawText) {
          return res.json({ success: true, provider: "claude", reply: rawText, slideUpdates: [], newSlides: [], quoteUpdates: {} });
        }
      } else {
        const errBody = await resp.text().catch(() => "");
        console.warn("Claude spar non-OK:", resp.status, errBody.slice(0, 200));
      }
    }

    // 2. Live Gemini
    if (cfg.geminiKey && (cfg.provider === "gemini" || cfg.provider === "auto" || !cfg.anthropicKey)) {
      try {
        const ai = new GoogleGenAI({ apiKey: cfg.geminiKey });
        const convoText = history
          .slice(-6)
          .map((h: any) => `${h.role === "assistant" ? "Assistent" : "Gebruiker"}: ${h.content}`)
          .join("\n");
        const resp = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: [
            {
              role: "user",
              parts: [
                { text: STUDIO_GRAAF_SKILL_SYSTEM_PROMPT },
                { text: `${contextSummary}\n\nEerder gesprek:\n${convoText}\n\nOpdracht / vraag:\n${message}\n\nAntwoord uitsluitend met het geldige JSON-object.` },
              ],
            },
          ],
          config: { responseMimeType: "application/json" },
        });
        const parsed = extractJsonObject(resp.text || "");
        if (parsed && typeof parsed.reply === "string") {
          return res.json({
            success: true,
            provider: "gemini",
            reply: parsed.reply,
            slideUpdates: Array.isArray(parsed.slideUpdates) ? parsed.slideUpdates : [],
            newSlides: Array.isArray(parsed.newSlides) ? parsed.newSlides : [],
            quoteUpdates: parsed.quoteUpdates || {},
          });
        }
        if (resp.text) {
          return res.json({ success: true, provider: "gemini", reply: resp.text, slideUpdates: [], newSlides: [], quoteUpdates: {} });
        }
      } catch (gemErr: any) {
        console.warn("Gemini spar fallback triggered:", gemErr?.message);
      }
    }

    // 3. Smart built-in Studio Graaf Skill-engine (works without API key & STILL generates real slide patches!)
    const lower = message.toLowerCase();
    const clientName = quoteContext.clientName || "jullie bedrijf";
    const slideUpdates: any[] = [];
    const newSlides: any[] = [];
    const intakeLines = String(quoteContext.intakeNotes || "")
      .split(/\n+/)
      .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
      .filter((l) => l.length > 6);

    const situationSlide = compactSlides.find((s: any) => s.kind === "situation");
    if (
      situationSlide &&
      (lower.includes("situatie") || lower.includes("intake") || lower.includes("verslag") || lower.includes("verwerk") || lower.includes("scherp"))
    ) {
      const selectedTitles = (quoteContext.items || []).map((i: any) => i.title).slice(0, 3).join(", ") || "Onze gekozen aanpak";
      const rows = [
        {
          vandaag: intakeLines[0] || `De huidige online zichtbaarheid van ${clientName} levert te weinig gerichte aanvragen op.`,
          doel: intakeLines[1] || `Een sterke online basis die structureel betere klanten in jullie regio aantrekt.`,
          hoe: selectedTitles,
        },
        {
          vandaag: intakeLines[2] || `Te veel losse tools en weinig zicht op wat online effectief opbrengt.`,
          doel: `Eén helder plan met vaste maandelijkse opvolging in gewone taal.`,
          hoe: `Maandrapport, korte lijnen met Warre en Gérard, en meetbare doelstellingen.`,
        },
        {
          vandaag: intakeLines[3] || `Geen tijd om zelf website, content of campagnes op te volgen.`,
          doel: `Volledige ontzorging terwijl website, accounts en data 100% van jullie blijven.`,
          hoe: `Vaste uitvoering door Studio Graaf met duidelijke afspraken vooraf.`,
        },
      ];
      slideUpdates.push({
        slideId: situationSlide.id,
        summary: `Situatie-dia aangescherpt voor ${clientName}${intakeLines.length > 0 ? " op basis van jullie intake-notities" : ""}`,
        patch: {
          title: `Waar ${clientName} staat en waar we heen gaan`,
          subtitle: intakeLines[0] ? `Op basis van ons gesprek met ${quoteContext.contactPerson || clientName}.` : `Concreet actieplan zonder omwegen voor ${clientName}.`,
          situationRows: rows,
        },
      });
    }

    const coverSlide = compactSlides.find((s: any) => s.kind === "cover");
    if (coverSlide && (lower.includes("voorpagina") || lower.includes("titel") || lower.includes("persoonlijk"))) {
      slideUpdates.push({
        slideId: coverSlide.id,
        summary: `Voorpagina titel & subtitel persoonlijker gemaakt voor ${clientName}`,
        patch: {
          title: quoteContext.projectName || `Groeiplan voor ${clientName}`,
          subtitle: `Voor ${quoteContext.contactPerson || clientName}`,
        },
      });
    }

    if (lower.includes("pakket") || lower.includes("bundel") || lower.includes("groei") || lower.includes("dominantie")) {
      newSlides.push({
        id: `slide-bundles-${Date.now()}`,
        kind: "service_value",
        theme: "light",
        eyebrow: "COMBINATIEPAKKETTEN",
        title: "Meer voordeel met één vast maandpakket",
        subtitle: "Kies één overzichtelijk pakket in plaats van losse maandelijkse diensten.",
        cards: [
          { title: "Starter · €599/mnd", text: "Hosting en onderhoud plus social media basis voor een vaste aanwezigheid." },
          { title: "Groei · €899/mnd", text: "Hosting, SEO Starter en social media basis in één groeipakket." },
          { title: "Dominantie · €2.099/mnd", text: "Hosting, SEO Pro, social media basis en volledig advertentiebeheer." },
          { title: "Eén aanspreekpunt", text: "Warre en Gérard volgen elke maand alles op in één vast overleg." },
          { title: "Helder maandrapport", text: "Wat we deden, wat het opleverde en wat we volgende maand bijsturen." },
          { title: "Alle data van jullie", text: "Geen vendor lock-in: website, accounts en data blijven eigendom van jullie." },
        ],
        banner: "Alle pakketprijzen zijn excl. btw. Minimale looptijd standaard 3 maanden, daarna maandelijks opzegbaar.",
      });
    }

    const missing: string[] = [];
    if (!quoteContext.clientName) missing.push("Exacte bedrijfsnaam + klantlogo (voor voorpagina & slotdia)");
    if (!quoteContext.contactPerson) missing.push("Voor- en achternaam contactpersoon");
    if (!quoteContext.intakeNotes) missing.push("Huidige situatie, knelpunten, doelgroep & regio (vul links/boven in de intake-box in)");

    const replyParts = [
      slideUpdates.length > 0 || newSlides.length > 0
        ? `Ik heb een concreet voorstel klaargezet op basis van de **Studio Graaf offerte-skill**. Klik hieronder op **"Pas toe op presentatie"** om de dia's direct bij te werken!`
        : `Ik denk mee volgens de **Studio Graaf offerte-skill**:`,
      missing.length > 0
        ? `\n**Intake-check (nog aan te vullen):**\n${missing.map((m) => `• ${m}`).join("\n")}`
        : "\n**Intake-check:** Basisgegevens en intake zijn ingevuld.",
      `\n_Opmerking: je draait nu op de lokale skill-engine. Vul in **Instellingen → AI Offerte Sparring** een **Claude API-key** (of Gemini key) in om volledig vrij met AI te sparren en elke gewenste dia automatisch te laten herschrijven._`,
    ];

    return res.json({
      success: true,
      provider: "skill-advisor",
      reply: replyParts.join("\n"),
      slideUpdates,
      newSlides,
      quoteUpdates: {},
    });
  } catch (error: any) {
    console.error("AI Spar error:", error);
    res.status(500).json({ success: false, error: error?.message || "Spar-fout" });
  }
});

// --- Portal Store REST API (Projectfases, Aanpassingen, Notities, Verlof, Balans, Ticket Credits, Maandelijkse Projecten) ---
const round4 = (n: number) => Math.round((Number(n) || 0) * 10000) / 10000;

function normalizeAndRollTicketAccount(acc: any, currentMonth: string) {
  let monthlyRemaining =
    acc.monthlyRemaining !== undefined
      ? round4(acc.monthlyRemaining)
      : acc.hasSubscription && acc.lastGrantMonth === currentMonth
      ? round4(Math.min(acc.monthlyCredits || 0, Math.max(0, acc.currentBalance || 0)))
      : 0;
  let purchasedCredits =
    acc.purchasedCredits !== undefined
      ? round4(acc.purchasedCredits)
      : round4((acc.currentBalance || 0) - monthlyRemaining);
  let lastGrantMonth = acc.lastGrantMonth;
  let transactions = Array.isArray(acc.transactions) ? [...acc.transactions] : [];
  let changed = acc.monthlyRemaining === undefined || acc.purchasedCredits === undefined;

  // Automatic monthly renewal: every new month, monthly package hours reset to monthlyCredits
  // while purchasedCredits NEVER expire and stay 100% untouched!
  if (acc.hasSubscription && (acc.monthlyCredits || 0) > 0 && lastGrantMonth !== currentMonth) {
    monthlyRemaining = round4(acc.monthlyCredits);
    lastGrantMonth = currentMonth;
    const minutes = Math.round(acc.monthlyCredits * 60);
    transactions = [
      {
        id: `tx-sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        clientId: acc.clientId,
        type: "subscription" as const,
        minutes,
        creditsDelta: round4(acc.monthlyCredits),
        note: `Maandpakket vernieuwd (${currentMonth})`,
        author: "Systeem",
        month: currentMonth,
        createdAt: new Date().toISOString(),
      },
      ...transactions,
    ];
    changed = true;
  }

  const currentBalance = round4(monthlyRemaining + purchasedCredits);
  if (currentBalance !== acc.currentBalance) changed = true;

  return {
    changed,
    account: {
      ...acc,
      monthlyRemaining,
      purchasedCredits,
      currentBalance,
      lastGrantMonth,
      transactions,
    },
  };
}

function autoGrantMonthlyTicketCreditsIfNeeded() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const current = readPortalStore();
  const accounts = current.ticketAccounts || {};
  let anyChanged = false;
  for (const acc of Object.values(accounts)) {
    if (normalizeAndRollTicketAccount(acc, currentMonth).changed) {
      anyChanged = true;
      break;
    }
  }
  if (!anyChanged) return current;

  return updatePortalStore((s) => {
    const updatedAccounts = { ...s.ticketAccounts };
    for (const [cid, acc] of Object.entries(updatedAccounts)) {
      if (!acc) continue;
      updatedAccounts[cid] = normalizeAndRollTicketAccount(acc, currentMonth).account;
    }
    return { ...s, ticketAccounts: updatedAccounts };
  });
}

const withScreenshotUrl = (cr: ProjectChangeRequest) =>
  cr.screenshotOneDriveId ? { ...cr, screenshotUrl: signedFileUrl(cr.screenshotOneDriveId) } : cr;

/** Een klant krijgt alleen wat bij de eigen projecten hoort; al het andere blijft leeg. */
async function portalStateForClient(store: ReturnType<typeof readPortalStore>, clientId: string) {
  const projectIds = (await getClientProjects(supabaseAdmin, clientId)).map((p) => String(p.id));
  const { data: tasks, error } = projectIds.length
    ? await supabaseAdmin.from("tasks").select("id").eq("type", "Extern").in("project_id", projectIds)
    : { data: [], error: null };
  if (error) throw error;

  const pick = <T,>(map: Record<string, T> | undefined, ids: string[]) =>
    Object.fromEntries(Object.entries(map || {}).filter(([id]) => ids.includes(id))) as Record<string, T>;
  const account = store.ticketAccounts?.[clientId];

  return {
    taskPhases: pick(store.taskPhases, (tasks || []).map((t: any) => String(t.id))),
    taskClients: pick(store.taskClients, (tasks || []).map((t: any) => String(t.id))),
    projectPhases: pick(store.projectPhases, projectIds),
    projectStagingUrls: pick(store.projectStagingUrls, projectIds),
    projectChangeRequests: store.projectChangeRequests
      .filter((cr) => projectIds.includes(cr.projectId))
      .map(withScreenshotUrl),
    ticketAccounts: account ? { [clientId]: { ...account, transactions: [] } } : {},
    projectBillitLinks: {},
    quoteBillitLinks: {},
    sharedNotes: [],
    leaveEntries: [],
    leaveAllowances: {},
    balance: { reimbursementTargets: {}, entries: [] },
    monthlyProjects: [],
    btwPeriods: {},
  };
}

app.get("/api/portal/state", async (_req, res) => {
  try {
    const auth: Auth = res.locals.auth;
    const store = autoGrantMonthlyTicketCreditsIfNeeded();
    const data =
      auth.role === "client"
        ? await portalStateForClient(store, auth.clientId)
        : { ...store, projectChangeRequests: store.projectChangeRequests.map(withScreenshotUrl) };
    res.json({ success: true, data });
  } catch (err) {
    console.error("Portal state error:", err);
    res.status(500).json({ success: false, error: "Kon portaaldata niet laden" });
  }
});

app.post("/api/portal/task-phase", (req, res) => {
  const { taskId, phase } = req.body || {};
  if (!taskId) return res.status(400).json({ success: false, error: "taskId ontbreekt" });
  const next = updatePortalStore((s) => ({
    ...s,
    taskPhases: { ...s.taskPhases, [taskId]: phase || "" },
  }));
  res.json({ success: true, taskPhases: next.taskPhases });
});

app.post("/api/portal/project-phases/:projectId", (req, res) => {
  const { projectId } = req.params;
  const { phases } = req.body || {};
  if (!Array.isArray(phases)) return res.status(400).json({ success: false, error: "phases moet een array zijn" });
  const next = updatePortalStore((s) => ({
    ...s,
    projectPhases: { ...s.projectPhases, [projectId]: phases },
  }));
  res.json({ success: true, phases: next.projectPhases[projectId] });
});

/** Fases en taakindeling van een projectsjabloon in één keer bewaren. */
app.post("/api/portal/project-template/:projectId", (req, res) => {
  const { projectId } = req.params;
  const { phases, taskPhases } = req.body || {};
  if (!Array.isArray(phases) || !taskPhases || typeof taskPhases !== "object") {
    return res.status(400).json({ success: false, error: "Fases of taken ontbreken" });
  }
  updatePortalStore((s) => ({
    ...s,
    projectPhases: { ...s.projectPhases, [projectId]: phases },
    taskPhases: { ...s.taskPhases, ...taskPhases },
  }));
  res.json({ success: true });
});

app.post("/api/portal/project-staging/:projectId", (req, res) => {
  const { projectId } = req.params;
  const rawUrl = String(req.body?.url || "").trim();
  const normalizedUrl = rawUrl && !/^https?:\/\//i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
  const next = updatePortalStore((s) => {
    const map = { ...(s.projectStagingUrls || {}) };
    if (normalizedUrl) map[projectId] = normalizedUrl;
    else delete map[projectId];
    return { ...s, projectStagingUrls: map };
  });
  res.json({ success: true, url: next.projectStagingUrls?.[projectId] || "", projectStagingUrls: next.projectStagingUrls });
});

app.post("/api/portal/change-requests", async (req, res) => {
  const body = req.body || {};
  if (!body.projectId || !body.title) {
    return res.status(400).json({ success: false, error: "projectId en title zijn verplicht" });
  }
  const allowedImageDataUrl = /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i;
  if (body.screenshotDataUrl && (typeof body.screenshotDataUrl !== "string" || !allowedImageDataUrl.test(body.screenshotDataUrl))) {
    return res.status(400).json({ success: false, error: "Enkel foto's (JPG, PNG, WEBP, GIF) zijn toegestaan." });
  }
  const rawScreenshot =
    typeof body.screenshotDataUrl === "string" && allowedImageDataUrl.test(body.screenshotDataUrl)
      ? body.screenshotDataUrl.slice(0, 1_500_000)
      : undefined;
  const deviceVal =
    body.device === "Desktop" || body.device === "Mobiel" || body.device === "Beide" ? body.device : "Beide";

  let screenshotOneDriveId: string | undefined = undefined;
  let fallbackDataUrl: string | undefined = rawScreenshot;

  // Store screenshot directly in OneDrive (<Project>/_Screenshots/) so portal_store.json stays 0 MB!
  if (rawScreenshot) {
    const cfg = getOneDriveConfig();
    if (cfg.configured) {
      try {
        const match = rawScreenshot.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (match) {
          const mime = match[1];
          const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
          const buf = Buffer.from(match[2], "base64");
          const token = await getOneDriveAccessToken();
          const projectSegs = resolveProjectOneDriveSegments(
            String(body.projectId),
            String(body.clientName || "Klant"),
            String(body.projectName || "Project"),
            cfg.rootFolder
          );
          const shotsFolder = await ensureOneDriveFolderPath(cfg.userEmail, token, [...projectSegs, "_Screenshots"]);
          const fileName = `aanpassing-${Date.now()}.${ext}`;
          const upRes = await fetch(
            `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${shotsFolder.id}:/${encodeURIComponent(fileName)}:/content`,
            {
              method: "PUT",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": mime,
              },
              body: buf,
            }
          );
          if (upRes.ok) {
            const upJson: any = await upRes.json();
            if (upJson?.id) {
              screenshotOneDriveId = String(upJson.id);
              fallbackDataUrl = undefined; // keep JSON store completely clean (0 bytes!)
            }
          }
        }
      } catch (e) {
        console.error("OneDrive screenshot upload fallback to local:", e);
      }
    }
  }

  const item: ProjectChangeRequest = {
    id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    projectId: String(body.projectId),
    pageName: String(body.pageName || "Algemeen").trim() || "Algemeen",
    device: deviceVal,
    screenshotOneDriveId,
    screenshotDataUrl: fallbackDataUrl,
    title: String(body.title),
    description: String(body.description || ""),
    author: String(body.author || "Gebruiker"),
    authorRole: body.authorRole === "client" ? "client" : "agency",
    status: "Nieuw",
    agencyReply: "",
    createdAt: new Date().toISOString(),
  };
  const next = updatePortalStore((s) => ({
    ...s,
    projectChangeRequests: [item, ...s.projectChangeRequests],
  }));
  if (item.authorRole === "client") {
    sendInternalNotification(
      `Nieuwe aanpassing van ${body.clientName || "klant"}: ${item.title}`,
      internalMail("Een klant heeft een aanpassing doorgegeven", [
        ["Klant", body.clientName],
        ["Project", body.projectName],
        ["Pagina", item.pageName],
        ["Toestel", item.device],
        ["Aanpassing", item.title],
        ["Beschrijving", item.description],
        ["Screenshot", rawScreenshot ? "Ja, te bekijken in het portaal" : ""],
      ]),
      GERARD
    );
  }
  // Alleen de aanpassingen van dit project: de lijst bevat ook die van andere klanten
  const items = next.projectChangeRequests.filter((cr) => cr.projectId === item.projectId).map(withScreenshotUrl);
  res.json({ success: true, item: withScreenshotUrl(item), items });
});

app.patch("/api/portal/change-requests/:id", (req, res) => {
  const { id } = req.params;
  const updates = req.body || {};
  const next = updatePortalStore((s) => ({
    ...s,
    projectChangeRequests: s.projectChangeRequests.map((cr) =>
      cr.id === id
        ? {
            ...cr,
            status: updates.status || cr.status,
            agencyReply: updates.agencyReply !== undefined ? updates.agencyReply : cr.agencyReply,
            phaseName: updates.phaseName || cr.phaseName,
          }
        : cr
    ),
  }));
  res.json({ success: true, items: next.projectChangeRequests.map(withScreenshotUrl) });
});

app.delete("/api/portal/change-requests/:id", async (req, res) => {
  const { id } = req.params;
  const before = readPortalStore().projectChangeRequests.find((cr) => cr.id === id);
  const next = updatePortalStore((s) => ({
    ...s,
    projectChangeRequests: s.projectChangeRequests.filter((cr) => cr.id !== id),
  }));
  if (before?.screenshotOneDriveId) {
    try {
      const cfg = getOneDriveConfig();
      if (cfg.configured) {
        const token = await getOneDriveAccessToken();
        await fetch(
          `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${encodeURIComponent(before.screenshotOneDriveId)}`,
          { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
        );
      }
    } catch {
      // ignore cleanup errors
    }
  }
  res.json({ success: true, items: next.projectChangeRequests.map(withScreenshotUrl) });
});

app.post("/api/portal/billit-links/project/:projectId", (req, res) => {
  const { projectId } = req.params;
  const { orderIds } = req.body || {};
  const list = Array.isArray(orderIds) ? orderIds.map(String) : [];
  const next = updatePortalStore((s) => ({
    ...s,
    projectBillitLinks: { ...s.projectBillitLinks, [projectId]: list },
  }));
  res.json({ success: true, projectBillitLinks: next.projectBillitLinks });
});

app.post("/api/portal/billit-links/quote/:quoteId", (req, res) => {
  const { quoteId } = req.params;
  const { orderId } = req.body || {};
  const next = updatePortalStore((s) => {
    const copy = { ...s.quoteBillitLinks };
    if (orderId) copy[quoteId] = String(orderId);
    else delete copy[quoteId];
    return { ...s, quoteBillitLinks: copy };
  });
  res.json({ success: true, quoteBillitLinks: next.quoteBillitLinks });
});

// Shared Notes (OneNote replacement)
app.post("/api/portal/notes", (req, res) => {
  const body = req.body || {};
  const now = new Date().toISOString();
  const note: SharedNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: String(body.title || "Nieuwe notitie"),
    folder: String(body.folder || "Algemeen"),
    content: String(body.content || ""),
    author: String(body.author || "Studio Graaf"),
    pinned: Boolean(body.pinned),
    tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
    createdAt: now,
    updatedAt: now,
  };
  const next = updatePortalStore((s) => ({
    ...s,
    sharedNotes: [note, ...s.sharedNotes],
  }));
  res.json({ success: true, note, notes: next.sharedNotes });
});

app.put("/api/portal/notes/:id", (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const next = updatePortalStore((s) => ({
    ...s,
    sharedNotes: s.sharedNotes.map((n) =>
      n.id === id
        ? {
            ...n,
            title: body.title !== undefined ? String(body.title) : n.title,
            folder: body.folder !== undefined ? String(body.folder) : n.folder,
            content: body.content !== undefined ? String(body.content) : n.content,
            pinned: body.pinned !== undefined ? Boolean(body.pinned) : n.pinned,
            tags: Array.isArray(body.tags) ? body.tags.map(String) : n.tags,
            author: body.author !== undefined ? String(body.author) : n.author,
            updatedAt: new Date().toISOString(),
          }
        : n
    ),
  }));
  res.json({ success: true, notes: next.sharedNotes });
});

app.delete("/api/portal/notes/:id", (req, res) => {
  const { id } = req.params;
  const next = updatePortalStore((s) => ({
    ...s,
    sharedNotes: s.sharedNotes.filter((n) => n.id !== id),
  }));
  res.json({ success: true, notes: next.sharedNotes });
});

// Leave Calendar (with strict max 1 day per person per date validation)
function getDateRangeList(startStr: string, endStr: string): string[] {
  const out: string[] = [];
  const s = new Date(startStr + "T00:00:00Z");
  const e = new Date((endStr || startStr) + "T00:00:00Z");
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return out;
  const cur = new Date(s.getTime());
  let guard = 0;
  while (cur <= e && guard < 366) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return out;
}

app.post("/api/portal/leave", (req, res) => {
  const body = req.body || {};
  if (!body.person || !body.startDate) {
    return res.status(400).json({ success: false, error: "Persoon en startdatum zijn verplicht" });
  }
  const person = String(body.person);
  const startDate = String(body.startDate);
  const endDate = String(body.endDate && body.endDate >= startDate ? body.endDate : startDate);
  const dayPart = (body.dayPart || "Volledige dag") as LeaveEntry["dayPart"];
  const type: LeaveEntry["type"] = body.type === "Ziekte" ? "Ziekte" : "Verlof";

  const current = readPortalStore();
  const existingForPerson = (current.leaveEntries || []).filter((l) => l.person === person);
  const daysToBook = getDateRangeList(startDate, endDate);

  for (const iso of daysToBook) {
    const overlapping = existingForPerson.filter((l) => iso >= l.startDate && iso <= (l.endDate || l.startDate));
    const hasFull = overlapping.some((l) => l.dayPart === "Volledige dag");
    const hasVm = overlapping.some((l) => l.dayPart === "Voormiddag");
    const hasNm = overlapping.some((l) => l.dayPart === "Namiddag");

    if (hasFull || (hasVm && hasNm)) {
      return res.status(400).json({
        success: false,
        error: `${person} heeft op ${iso} al een volledige dag verlof of ziekte staan.`,
      });
    }
    if (dayPart === "Volledige dag" && (hasVm || hasNm)) {
      return res.status(400).json({
        success: false,
        error: `${person} heeft op ${iso} al een halve dag staan (${hasVm ? "voormiddag" : "namiddag"}). Kies enkel de ${hasVm ? "namiddag" : "voormiddag"}.`,
      });
    }
    if (dayPart === "Voormiddag" && hasVm) {
      return res.status(400).json({
        success: false,
        error: `${person} heeft op ${iso} al iets staan in de voormiddag.`,
      });
    }
    if (dayPart === "Namiddag" && hasNm) {
      return res.status(400).json({
        success: false,
        error: `${person} heeft op ${iso} al iets staan in de namiddag.`,
      });
    }
  }

  const entry: LeaveEntry = {
    id: `lv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    person,
    type,
    startDate,
    endDate,
    dayPart,
    note: String(body.note || ""),
    createdAt: new Date().toISOString(),
  };
  const next = updatePortalStore((s) => ({
    ...s,
    leaveEntries: [entry, ...s.leaveEntries],
  }));
  res.json({ success: true, entry, entries: next.leaveEntries });
});

app.delete("/api/portal/leave/:id", (req, res) => {
  const { id } = req.params;
  const next = updatePortalStore((s) => ({
    ...s,
    leaveEntries: s.leaveEntries.filter((l) => l.id !== id),
  }));
  res.json({ success: true, entries: next.leaveEntries });
});

app.post("/api/portal/leave/allowances", (req, res) => {
  const { allowances } = req.body || {};
  if (!allowances || typeof allowances !== "object") {
    return res.status(400).json({ success: false, error: "allowances ontbreekt" });
  }
  const next = updatePortalStore((s) => ({
    ...s,
    leaveAllowances: { ...(s.leaveAllowances || {}), ...allowances },
  }));
  res.json({ success: true, leaveAllowances: next.leaveAllowances });
});

// Balance Tool (2 boards: reimbursement pot + personal balance between Gérard & Warre)
app.post("/api/portal/balance/targets", (req, res) => {
  const { targets } = req.body || {};
  if (!targets || typeof targets !== "object") {
    return res.status(400).json({ success: false, error: "targets ontbreekt" });
  }
  const next = updatePortalStore((s) => ({
    ...s,
    balance: {
      ...s.balance,
      reimbursementTargets: { ...s.balance.reimbursementTargets, ...targets },
    },
  }));
  res.json({ success: true, balance: next.balance });
});

app.post("/api/portal/balance/entry", (req, res) => {
  const body = req.body || {};
  const amount = Number(body.amount);
  if (!body.person || !body.description || isNaN(amount) || amount <= 0) {
    return res.status(400).json({ success: false, error: "Persoon, omschrijving en geldig bedrag (> 0) zijn verplicht" });
  }
  const entry: BalanceEntry = {
    id: `bal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    board: body.board === "reimbursement" ? "reimbursement" : "personal",
    person: String(body.person),
    description: String(body.description),
    amount: Math.round(amount * 100) / 100,
    category: String(body.category || "Algemeen"),
    date: String(body.date || new Date().toISOString().slice(0, 10)),
    entryType: body.entryType === "topup" ? "topup" : "expense",
    note: String(body.note || ""),
    createdAt: new Date().toISOString(),
  };
  const next = updatePortalStore((s) => ({
    ...s,
    balance: {
      ...s.balance,
      entries: [entry, ...s.balance.entries],
    },
  }));
  res.json({ success: true, entry, balance: next.balance });
});

app.delete("/api/portal/balance/entry/:id", (req, res) => {
  const { id } = req.params;
  const next = updatePortalStore((s) => ({
    ...s,
    balance: {
      ...s.balance,
      entries: s.balance.entries.filter((e) => e.id !== id),
    },
  }));
  res.json({ success: true, balance: next.balance });
});

// Ticketing Credits (2-potten model: Maandpakket-uren vernieuwen elke maand automatisch; Aangekochte credits blijven altijd geldig)
app.post("/api/portal/tickets/account", (req, res) => {
  const body = req.body || {};
  const clientId = String(body.clientId || "");
  if (!clientId) return res.status(400).json({ success: false, error: "clientId ontbreekt" });

  const currentMonth = new Date().toISOString().slice(0, 7);
  const next = updatePortalStore((s) => {
    const existingRaw = s.ticketAccounts[clientId];
    const existing = existingRaw ? normalizeAndRollTicketAccount(existingRaw, currentMonth).account : undefined;

    const hasSubscription = Boolean(body.hasSubscription);
    const monthlyCredits = hasSubscription ? Math.max(0, round4(Number(body.monthlyCredits || 0))) : 0;
    const purchasedCredits = existing ? round4(existing.purchasedCredits) : 0;
    let monthlyRemaining = existing ? round4(existing.monthlyRemaining) : 0;
    let lastGrantMonth = existing?.lastGrantMonth;
    let transactions = existing ? [...existing.transactions] : [];

    if (!hasSubscription || monthlyCredits === 0) {
      // Turning off monthly package clears monthly allowance, keeps purchased credits 100% intact
      monthlyRemaining = 0;
    } else if (lastGrantMonth !== currentMonth) {
      // Immediately initialize this month's allowance
      monthlyRemaining = monthlyCredits;
      lastGrantMonth = currentMonth;
      transactions = [
        {
          id: `tx-sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          clientId,
          type: "subscription" as const,
          minutes: Math.round(monthlyCredits * 60),
          creditsDelta: monthlyCredits,
          note: `Maandpakket gestart (${currentMonth}: ${monthlyCredits} cr/mnd)`,
          author: "Systeem",
          month: currentMonth,
          createdAt: new Date().toISOString(),
        },
        ...transactions,
      ];
    } else if (existing && existing.monthlyCredits !== monthlyCredits) {
      // Mid-month adjustment of monthly package size: adjust remaining by delta
      const delta = round4(monthlyCredits - existing.monthlyCredits);
      monthlyRemaining = Math.max(0, round4(monthlyRemaining + delta));
    }

    const updated = {
      clientId,
      clientName: String(body.clientName || existing?.clientName || "Klant"),
      hasSubscription,
      monthlyCredits,
      monthlyRemaining,
      purchasedCredits,
      rollover: false,
      currentBalance: round4(monthlyRemaining + purchasedCredits),
      lastGrantMonth,
      transactions,
    };
    return {
      ...s,
      ticketAccounts: { ...s.ticketAccounts, [clientId]: updated },
    };
  });
  res.json({ success: true, account: next.ticketAccounts[clientId], ticketAccounts: next.ticketAccounts });
});

app.post("/api/portal/tickets/transaction", (req, res) => {
  const body = req.body || {};
  const clientId = String(body.clientId || "");
  const minutes = Number(body.minutes);
  if (!clientId || isNaN(minutes) || minutes === 0) {
    return res.status(400).json({ success: false, error: "clientId en geldig aantal minuten zijn verplicht" });
  }
  const currentMonth = new Date().toISOString().slice(0, 7);
  const creditsDelta = round4(minutes / 60);

  const next = updatePortalStore((s) => {
    const existingRaw = s.ticketAccounts[clientId] || {
      clientId,
      clientName: String(body.clientName || "Klant"),
      hasSubscription: false,
      monthlyCredits: 0,
      monthlyRemaining: 0,
      purchasedCredits: 0,
      rollover: false,
      currentBalance: 0,
      transactions: [],
    };
    const acc = normalizeAndRollTicketAccount(existingRaw, currentMonth).account;

    let monthlyRemaining = acc.monthlyRemaining;
    let purchasedCredits = acc.purchasedCredits;
    let fromMonthly = 0;
    let fromPurchased = 0;

    if (minutes > 0) {
      // Purchased credits: NEVER expire, always go into purchasedCredits pot
      purchasedCredits = round4(purchasedCredits + creditsDelta);
    } else {
      // Usage deduction: FIRST use monthly package hours, THEN non-expiring purchased credits
      const used = Math.abs(creditsDelta);
      fromMonthly = round4(Math.min(Math.max(0, monthlyRemaining), used));
      fromPurchased = round4(used - fromMonthly);
      monthlyRemaining = round4(monthlyRemaining - fromMonthly);
      purchasedCredits = round4(purchasedCredits - fromPurchased);
    }

    const tx: TicketCreditTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientId,
      type: body.type || (minutes < 0 ? "usage" : "topup"),
      minutes,
      creditsDelta,
      fromMonthly: minutes < 0 ? fromMonthly : undefined,
      fromPurchased: minutes < 0 ? fromPurchased : undefined,
      ticketId: body.ticketId ? String(body.ticketId) : undefined,
      ticketTitle: body.ticketTitle ? String(body.ticketTitle) : undefined,
      note: String(body.note || ""),
      author: String(body.author || "Studio Graaf"),
      month: String(body.month || currentMonth),
      createdAt: new Date().toISOString(),
    };

    const currentBalance = round4(monthlyRemaining + purchasedCredits);
    return {
      ...s,
      ticketAccounts: {
        ...s.ticketAccounts,
        [clientId]: {
          ...acc,
          monthlyRemaining,
          purchasedCredits,
          currentBalance,
          transactions: [tx, ...acc.transactions],
        },
      },
    };
  });
  res.json({ success: true, account: next.ticketAccounts[clientId], ticketAccounts: next.ticketAccounts });
});

app.post("/api/portal/tickets/monthly-grant", (req, res) => {
  const { month } = req.body || {};
  const targetMonth = String(month || new Date().toISOString().slice(0, 7));
  const next = updatePortalStore((s) => {
    const updatedAccounts = { ...s.ticketAccounts };
    for (const [cid, acc] of Object.entries(updatedAccounts)) {
      if (!acc) continue;
      updatedAccounts[cid] = normalizeAndRollTicketAccount(acc, targetMonth).account;
    }
    return { ...s, ticketAccounts: updatedAccounts };
  });
  res.json({ success: true, ticketAccounts: next.ticketAccounts });
});

app.delete("/api/portal/tickets/transaction/:clientId/:txId", (req, res) => {
  const { clientId, txId } = req.params;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const next = updatePortalStore((s) => {
    const raw = s.ticketAccounts[clientId];
    if (!raw) return s;
    const acc = normalizeAndRollTicketAccount(raw, currentMonth).account;
    const target = acc.transactions.find((t) => t.id === txId);
    if (!target) return s;

    let monthlyRemaining = acc.monthlyRemaining;
    let purchasedCredits = acc.purchasedCredits;

    if (target.minutes < 0) {
      // Restore exact split back to each pot
      const fm = target.fromMonthly ?? 0;
      const fp = target.fromPurchased ?? Math.abs(target.creditsDelta) - fm;
      if (!target.month || target.month === currentMonth) {
        monthlyRemaining = round4(monthlyRemaining + fm);
      }
      purchasedCredits = round4(purchasedCredits + fp);
    } else if (target.type === "topup") {
      purchasedCredits = round4(purchasedCredits - target.creditsDelta);
    }

    const currentBalance = round4(monthlyRemaining + purchasedCredits);
    return {
      ...s,
      ticketAccounts: {
        ...s.ticketAccounts,
        [clientId]: {
          ...acc,
          monthlyRemaining,
          purchasedCredits,
          currentBalance,
          transactions: acc.transactions.filter((t) => t.id !== txId),
        },
      },
    };
  });
  res.json({ success: true, account: next.ticketAccounts[clientId], ticketAccounts: next.ticketAccounts });
});

app.delete("/api/portal/tickets/account/:clientId", (req, res) => {
  const { clientId } = req.params;
  const next = updatePortalStore((s) => {
    const copy = { ...s.ticketAccounts };
    delete copy[clientId];
    return { ...s, ticketAccounts: copy };
  });
  res.json({ success: true, ticketAccounts: next.ticketAccounts });
});

// Helper: automatically create/link a MonthlyProject when a quote with monthly/yearly services is signed
async function ensureMonthlyProjectFromQuote(quote: any): Promise<{ created: boolean; project?: MonthlyProject; reason?: string }> {
  if (!quote || !quote.id) return { created: false, reason: "Ongeldige offerte" };
  const items: any[] = Array.isArray(quote.items) ? quote.items : [];
  const recurring = items.filter(
    (it) => it && it.selected && !it.isOptional && (it.billingType === "monthly" || it.billingType === "yearly")
  );
  if (recurring.length === 0) {
    return { created: false, reason: "Geen maandelijkse diensten in offerte" };
  }

  const store = readPortalStore();
  const existing = (store.monthlyProjects || []).find((mp) => mp.quoteId && mp.quoteId === String(quote.id));
  if (existing) {
    return { created: false, project: existing, reason: "Al aangemaakt vanuit deze offerte" };
  }

  const companyName = String(quote.client?.companyName || quote.projectName || "Klant").trim();
  let clientId: string | undefined = undefined;

  if (supabaseAdmin && companyName) {
    try {
      const { data: existingClients } = await supabaseAdmin
        .from("clients")
        .select("id, name")
        .ilike("name", companyName)
        .limit(1);

      if (existingClients && existingClients.length > 0) {
        clientId = String(existingClients[0].id);
      } else {
        const addressParts = [quote.client?.address, quote.client?.postalCode, quote.client?.city].filter(Boolean).join(", ");
        const { data: createdClient } = await supabaseAdmin
          .from("clients")
          .insert([{ name: companyName, industry: "KMO", status: "Actief", address: addressParts || "" }])
          .select("id")
          .single();
        if (createdClient?.id) clientId = String(createdClient.id);
      }
    } catch (e) {
      console.error("ensureMonthlyProjectFromQuote client lookup/create failed:", e);
    }
  }

  let monthlyAmount = 0;
  let allYearly = true;
  const serviceNames: string[] = [];
  const deliverables: { id: string; title: string }[] = [];
  const seenDeliv = new Set<string>();

  recurring.forEach((it, idx) => {
    const qty = Number(it.quantity ?? 1) || 1;
    const price = Number(it.price ?? it.defaultPrice ?? 0) || 0;
    const disc = Number(it.discountPercent || 0) || 0;
    const lineNet = price * qty * (1 - disc / 100);
    if (it.billingType === "yearly") {
      monthlyAmount += lineNet / 12;
    } else {
      allYearly = false;
      monthlyAmount += lineNet;
    }
    const sName = String(it.name || "Maandelijkse dienst").trim();
    if (sName) serviceNames.push(sName);

    const rawTasks: string[] =
      Array.isArray(it.deliverables) && it.deliverables.length > 0
        ? it.deliverables
        : Array.isArray(it.detailedScope) && it.detailedScope.length > 0
        ? it.detailedScope.slice(0, 3)
        : [sName];

    rawTasks.forEach((t, tIdx) => {
      const clean = String(t || "").trim();
      if (!clean || seenDeliv.has(clean.toLowerCase())) return;
      seenDeliv.add(clean.toLowerCase());
      deliverables.push({ id: `del-q-${Date.now()}-${idx}-${tIdx}`, title: clean });
    });
  });

  monthlyAmount = Math.round(monthlyAmount * 100) / 100;
  const repName = String(quote.salesRepresentative?.name || "");
  const owner = repName.toLowerCase().includes("warre") ? "Warre" : "Gérard";

  const mp: MonthlyProject = {
    id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    clientId,
    clientName: companyName,
    quoteId: String(quote.id),
    quoteNumber: quote.quoteNumber ? String(quote.quoteNumber) : undefined,
    title: serviceNames.join(" + ") || String(quote.projectName || "Maandelijks traject"),
    services: serviceNames,
    monthlyAmount,
    billingCycle: allYearly ? "yearly" : "monthly",
    startDate: new Date().toISOString().slice(0, 10),
    minMonths: Math.max(0, Number(quote.minMonths ?? 3)),
    endDate: retainerEndDate(today(), Math.max(0, Number(quote.minMonths ?? 3))),
    status: "Actief",
    owner,
    billitMatchName: companyName,
    deliverables: deliverables.slice(0, 8),
    completedByMonth: {},
    notes: quote.quoteNumber ? `Automatisch aangemaakt bij ondertekening offerte ${quote.quoteNumber}` : "",
    createdAt: new Date().toISOString(),
  };

  updatePortalStore((s) => ({
    ...s,
    monthlyProjects: [mp, ...s.monthlyProjects],
  }));

  return { created: true, project: mp };
}

// Monthly Projects (Overzicht maandelijkse projecten)
app.post("/api/portal/monthly-projects/from-quote", async (req, res) => {
  try {
    const { quote } = req.body || {};
    const result = await ensureMonthlyProjectFromQuote(quote);
    const store = readPortalStore();
    res.json({ success: true, ...result, monthlyProjects: store.monthlyProjects });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Kon maandelijks project niet aanmaken uit offerte" });
  }
});

app.post("/api/portal/monthly-projects", (req, res) => {
  const body = req.body || {};
  if (!body.clientName || !body.title) {
    return res.status(400).json({ success: false, error: "Klant en titel zijn verplicht" });
  }
  const mp: MonthlyProject = {
    id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    clientId: body.clientId ? String(body.clientId) : undefined,
    clientName: String(body.clientName),
    projectId: body.projectId ? String(body.projectId) : undefined,
    projectName: body.projectName ? String(body.projectName) : undefined,
    quoteId: body.quoteId ? String(body.quoteId) : undefined,
    quoteNumber: body.quoteNumber ? String(body.quoteNumber) : undefined,
    title: String(body.title),
    services: Array.isArray(body.services) ? body.services.map(String) : [],
    monthlyAmount: Math.max(0, Number(body.monthlyAmount || 0)),
    billingCycle: body.billingCycle === "yearly" ? "yearly" : "monthly",
    startDate: String(body.startDate || new Date().toISOString().slice(0, 10)),
    minMonths: Math.max(0, Number(body.minMonths ?? 3)),
    // Zonder keuze volgt de einddatum uit de minimumduur; leeg betekent doorlopend
    endDate:
      body.endDate === undefined
        ? retainerEndDate(String(body.startDate || today()), Math.max(0, Number(body.minMonths ?? 3)))
        : /^\d{4}-\d{2}-\d{2}$/.test(body.endDate) ? body.endDate : "",
    status: body.status || "Actief",
    owner: String(body.owner || "Gérard"),
    billitMatchName: String(body.billitMatchName || body.clientName),
    deliverables: Array.isArray(body.deliverables) ? body.deliverables : [],
    completedByMonth: body.completedByMonth || {},
    notes: String(body.notes || ""),
    createdAt: new Date().toISOString(),
  };
  const next = updatePortalStore((s) => ({
    ...s,
    monthlyProjects: [mp, ...s.monthlyProjects],
  }));
  res.json({ success: true, project: mp, monthlyProjects: next.monthlyProjects });
});

app.put("/api/portal/monthly-projects/:id", (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const next = updatePortalStore((s) => ({
    ...s,
    monthlyProjects: s.monthlyProjects.map((mp) =>
      mp.id === id ? { ...mp, ...body, id } : mp
    ),
  }));
  res.json({ success: true, monthlyProjects: next.monthlyProjects });
});

app.post("/api/portal/monthly-projects/:id/toggle-deliverable", (req, res) => {
  const { id } = req.params;
  const { month, deliverableId } = req.body || {};
  if (!month || !deliverableId) return res.status(400).json({ success: false, error: "month & deliverableId vereist" });
  const next = updatePortalStore((s) => ({
    ...s,
    monthlyProjects: s.monthlyProjects.map((mp) => {
      if (mp.id !== id) return mp;
      const current = mp.completedByMonth[month] || [];
      const exists = current.includes(deliverableId);
      const updatedList = exists ? current.filter((d) => d !== deliverableId) : [...current, deliverableId];
      return {
        ...mp,
        completedByMonth: { ...mp.completedByMonth, [month]: updatedList },
      };
    }),
  }));
  res.json({ success: true, monthlyProjects: next.monthlyProjects });
});

app.delete("/api/portal/monthly-projects/:id", (req, res) => {
  const { id } = req.params;
  const next = updatePortalStore((s) => ({
    ...s,
    monthlyProjects: s.monthlyProjects.filter((mp) => mp.id !== id),
  }));
  res.json({ success: true, monthlyProjects: next.monthlyProjects });
});

// --- Microsoft OneDrive / SharePoint (Microsoft Graph App-Only, Resumable Uploads) ---
let oneDriveTokenCache: { token: string; expiresAt: number } | null = null;

function readAppSettingsRaw(): Record<string, any> {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8")) || {};
    }
  } catch {
    // ignore
  }
  return {};
}

function getOneDriveConfig() {
  const s = readAppSettingsRaw();
  const tenantId = String(s.onedrive_tenant_id || process.env.ONEDRIVE_TENANT_ID || "").trim();
  const clientId = String(s.onedrive_client_id || process.env.ONEDRIVE_CLIENT_ID || "").trim();
  const clientSecret = String(s.onedrive_client_secret || process.env.ONEDRIVE_CLIENT_SECRET || "").trim();
  const userEmail = String(s.onedrive_user_email || process.env.ONEDRIVE_USER_EMAIL || "").trim();
  const rootFolder = String(s.onedrive_root_folder || process.env.ONEDRIVE_ROOT_FOLDER || "Studio Graaf Portaal").trim();
  const configured = Boolean(tenantId && clientId && clientSecret && userEmail);
  return { tenantId, clientId, clientSecret, userEmail, rootFolder, configured };
}

function sanitizeOneDriveSegment(name: string, fallback: string) {
  const cleaned = String(name || "")
    .replace(/[\\/:*?"<>|#%]/g, "-")
    .replace(/\.+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

async function getOneDriveAccessToken(): Promise<string> {
  const cfg = getOneDriveConfig();
  if (!cfg.configured) {
    throw new Error("OneDrive is nog niet ingesteld (ga naar Instellingen → Microsoft OneDrive).");
  }
  if (oneDriveTokenCache && oneDriveTokenCache.expiresAt > Date.now() + 120_000) {
    return oneDriveTokenCache.token;
  }
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });
  const tokenRes = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    }
  );
  const tokenJson: any = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(
      tokenJson.error_description || tokenJson.error || "Kon geen Microsoft Graph token ophalen (controleer Tenant/Client ID & Secret)."
    );
  }
  oneDriveTokenCache = {
    token: tokenJson.access_token,
    expiresAt: Date.now() + (Number(tokenJson.expires_in) || 3600) * 1000,
  };
  return tokenJson.access_token;
}

async function ensureOneDriveFolderPath(
  userEmail: string,
  token: string,
  segments: string[]
): Promise<{ id: string; path: string; webUrl: string }> {
  const cleanSegments = segments.map((s) => sanitizeOneDriveSegment(s, "Map")).filter(Boolean);
  const fullPath = cleanSegments.join("/");
  const encodedPath = cleanSegments.map(encodeURIComponent).join("/");
  const userPart = encodeURIComponent(userEmail);

  // Fast path: check if full folder already exists
  const checkRes = await fetch(
    `https://graph.microsoft.com/v1.0/users/${userPart}/drive/root:/${encodedPath}?$select=id,name,webUrl`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (checkRes.ok) {
    const existing: any = await checkRes.json();
    return { id: existing.id, path: fullPath, webUrl: existing.webUrl || "" };
  }

  // Create segment by segment cleanly
  let parentId: string | null = null;
  let lastWebUrl = "";
  for (const seg of cleanSegments) {
    const createUrl = parentId
      ? `https://graph.microsoft.com/v1.0/users/${userPart}/drive/items/${parentId}/children`
      : `https://graph.microsoft.com/v1.0/users/${userPart}/drive/root/children`;

    const cRes = await fetch(createUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: seg,
        folder: {},
        "@microsoft.graph.conflictBehavior": "fail",
      }),
    });

    if (cRes.ok) {
      const created: any = await cRes.json();
      parentId = created.id;
      lastWebUrl = created.webUrl || "";
    } else if (cRes.status === 409) {
      // Already exists -> look it up
      const lookupUrl = parentId
        ? `https://graph.microsoft.com/v1.0/users/${userPart}/drive/items/${parentId}:/${encodeURIComponent(seg)}?$select=id,webUrl`
        : `https://graph.microsoft.com/v1.0/users/${userPart}/drive/root:/${encodeURIComponent(seg)}?$select=id,webUrl`;
      const lRes = await fetch(lookupUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (!lRes.ok) {
        const errTxt = await lRes.text();
        throw new Error(`Kon OneDrive map "${seg}" niet openen: ${errTxt}`);
      }
      const found: any = await lRes.json();
      parentId = found.id;
      lastWebUrl = found.webUrl || "";
    } else {
      const errJson: any = await cRes.json().catch(() => ({}));
      throw new Error(errJson?.error?.message || `Kon OneDrive map "${seg}" niet aanmaken (HTTP ${cRes.status})`);
    }
  }

  if (!parentId) throw new Error("Kon geen OneDrive projectmap aanmaken");
  return { id: parentId, path: fullPath, webUrl: lastWebUrl };
}

function resolveProjectOneDriveSegments(projectId: string, clientName: string, projectName: string, rootFolder: string): string[] {
  const store = readPortalStore();
  const customPath = (store.projectOneDriveFolders?.[projectId] || "").trim();
  if (customPath) {
    return customPath.split("/").map((s) => s.trim()).filter(Boolean);
  }
  const rootSegs = rootFolder.split("/").map((s) => s.trim()).filter(Boolean);
  return [
    ...rootSegs,
    sanitizeOneDriveSegment(clientName, "Klant"),
    sanitizeOneDriveSegment(projectName, "Project"),
  ];
}

function classifyFileKind(name: string, mimeType: string, isFolder: boolean): "folder" | "image" | "video" | "pdf" | "file" {
  if (isFolder) return "folder";
  const ext = (name.split(".").pop() || "").toLowerCase();
  const m = (mimeType || "").toLowerCase();
  if (m.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif", "svg", "heic", "avif"].includes(ext)) return "image";
  if (m.startsWith("video/") || ["mp4", "mov", "webm", "m4v", "avi", "mkv"].includes(ext)) return "video";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  return "file";
}

app.get("/api/onedrive/config", (_req, res) => {
  const cfg = getOneDriveConfig();
  res.json({
    success: true,
    configured: cfg.configured,
    tenantId: cfg.tenantId,
    clientId: cfg.clientId,
    hasClientSecret: Boolean(cfg.clientSecret),
    secretPreview: cfg.clientSecret ? `${cfg.clientSecret.slice(0, 4)}••••${cfg.clientSecret.slice(-3)}` : "",
    userEmail: cfg.userEmail,
    rootFolder: cfg.rootFolder,
  });
});

app.post("/api/onedrive/config", (req, res) => {
  try {
    const body = req.body || {};
    const current = readAppSettingsRaw();
    const updated: Record<string, any> = {
      ...current,
      onedrive_tenant_id: body.tenantId !== undefined ? String(body.tenantId).trim() : current.onedrive_tenant_id,
      onedrive_client_id: body.clientId !== undefined ? String(body.clientId).trim() : current.onedrive_client_id,
      onedrive_user_email: body.userEmail !== undefined ? String(body.userEmail).trim() : current.onedrive_user_email,
      onedrive_root_folder:
        body.rootFolder !== undefined
          ? String(body.rootFolder).trim() || "Studio Graaf Portaal"
          : current.onedrive_root_folder || "Studio Graaf Portaal",
    };
    if (body.clientSecret && String(body.clientSecret).trim()) {
      updated.onedrive_client_secret = String(body.clientSecret).trim();
    }
    if (body.clearSecret) {
      delete updated.onedrive_client_secret;
    }
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2));
    syncSettingsToCloud(updated);
    oneDriveTokenCache = null;
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Kon OneDrive instellingen niet opslaan" });
  }
});

app.post("/api/onedrive/test", async (_req, res) => {
  try {
    const cfg = getOneDriveConfig();
    if (!cfg.configured) {
      return res.json({ success: false, error: "Vul eerst Tenant ID, Client ID, Client Secret en OneDrive e-mailadres in." });
    }
    oneDriveTokenCache = null;
    const token = await getOneDriveAccessToken();
    const driveRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive?$select=id,driveType,owner,quota`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const driveJson: any = await driveRes.json();
    if (!driveRes.ok) {
      return res.json({
        success: false,
        error:
          driveJson?.error?.message ||
          `Microsoft Graph gaf HTTP ${driveRes.status}. Controleer of de API-machtiging 'Files.ReadWrite.All' (Application) Admin Consent heeft in Microsoft Entra ID.`,
      });
    }
    const usedGB = Math.round(((driveJson.quota?.used || 0) / (1024 ** 3)) * 10) / 10;
    const totalGB = Math.round(((driveJson.quota?.total || 0) / (1024 ** 3)) * 10) / 10;
    const freeGB = Math.round(((driveJson.quota?.remaining || 0) / (1024 ** 3)) * 10) / 10;
    res.json({
      success: true,
      ownerName: driveJson.owner?.user?.displayName || cfg.userEmail,
      driveType: driveJson.driveType || "business",
      usedGB,
      totalGB,
      freeGB,
    });
  } catch (err: any) {
    res.json({ success: false, error: err?.message || "Verbinding met OneDrive mislukt" });
  }
});

app.post("/api/onedrive/project/:projectId/folder", (req, res) => {
  const { projectId } = req.params;
  const customPath = String(req.body?.customPath || "").trim().replace(/^\/+|\/+$/g, "");
  const next = updatePortalStore((s) => {
    const map = { ...(s.projectOneDriveFolders || {}) };
    const shareMap = { ...(s.projectOneDriveShareLinks || {}) };
    if (customPath) map[projectId] = customPath;
    else delete map[projectId];
    delete shareMap[projectId]; // reset cached share link when folder changes
    return { ...s, projectOneDriveFolders: map, projectOneDriveShareLinks: shareMap };
  });
  res.json({ success: true, customPath: next.projectOneDriveFolders?.[projectId] || "" });
});

app.post("/api/onedrive/project/:projectId/share-link", async (req, res) => {
  try {
    const cfg = getOneDriveConfig();
    if (!cfg.configured) {
      return res.status(400).json({ success: false, error: "OneDrive is nog niet ingesteld" });
    }
    const { projectId } = req.params;
    const { clientName, projectName, forceRefresh } = req.body || {};

    const store = readPortalStore();
    const cachedUrl = store.projectOneDriveShareLinks?.[projectId];
    if (cachedUrl && !forceRefresh) {
      return res.json({ success: true, shareUrl: cachedUrl, cached: true });
    }

    const segments = resolveProjectOneDriveSegments(
      projectId,
      String(clientName || "Klant"),
      String(projectName || "Project"),
      cfg.rootFolder
    );
    const token = await getOneDriveAccessToken();
    const folder = await ensureOneDriveFolderPath(cfg.userEmail, token, segments);

    // Create an isolated read-only link strictly scoped to THIS project folder (cannot navigate up)
    const linkRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${folder.id}/createLink`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "view",
          scope: "anonymous",
        }),
      }
    );
    const linkJson: any = await linkRes.json();
    const shareUrl = linkJson?.link?.webUrl;
    if (!linkRes.ok || !shareUrl) {
      return res.status(400).json({
        success: false,
        error:
          linkJson?.error?.message ||
          "Microsoft 365 staat externe 'Iedereen met de link'-deellinks nog niet toe. Zet in Microsoft 365 Admin Center → SharePoint → Delen de OneDrive-optie op 'Iedereen'.",
      });
    }

    updatePortalStore((s) => ({
      ...s,
      projectOneDriveShareLinks: {
        ...(s.projectOneDriveShareLinks || {}),
        [projectId]: shareUrl,
      },
    }));

    res.json({ success: true, shareUrl, cached: false });
  } catch (err: any) {
    console.error("OneDrive share-link error:", err);
    res.status(500).json({ success: false, error: err?.message || "Kon deellink niet aanmaken" });
  }
});

app.get("/api/onedrive/project/:projectId/files", async (req, res) => {
  try {
    const cfg = getOneDriveConfig();
    if (!cfg.configured) {
      return res.json({ success: true, configured: false, files: [], folderPath: "", folderWebUrl: "" });
    }
    const { projectId } = req.params;
    const clientName = String(req.query.clientName || "Klant");
    const projectName = String(req.query.projectName || "Project");
    const segments = resolveProjectOneDriveSegments(projectId, clientName, projectName, cfg.rootFolder);

    const token = await getOneDriveAccessToken();
    const folder = await ensureOneDriveFolderPath(cfg.userEmail, token, segments);

    const listRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${folder.id}/children?$expand=thumbnails($select=medium,large)&$top=200&$orderby=lastModifiedDateTime%20desc`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const listJson: any = await listRes.json();
    if (!listRes.ok) {
      return res.status(500).json({
        success: false,
        configured: true,
        error: listJson?.error?.message || "Kon bestanden in OneDrive map niet ophalen",
      });
    }

    const files = (listJson.value || []).map((item: any) => {
      const isFolder = Boolean(item.folder);
      const mimeType = item.file?.mimeType || "";
      const thumb = Array.isArray(item.thumbnails) && item.thumbnails.length > 0 ? item.thumbnails[0] : null;
      return {
        id: item.id,
        name: item.name,
        size: Number(item.size || 0),
        mimeType,
        kind: classifyFileKind(item.name || "", mimeType, isFolder),
        lastModified: item.lastModifiedDateTime || "",
        webUrl: item.webUrl || "",
        downloadUrl: item["@microsoft.graph.downloadUrl"] || signedFileUrl(item.id),
        streamUrl: signedFileUrl(item.id),
        thumbnailUrl: thumb?.medium?.url || thumb?.large?.url || "",
        largeThumbnailUrl: thumb?.large?.url || thumb?.medium?.url || "",
      };
    });

    const store = readPortalStore();
    res.json({
      success: true,
      configured: true,
      folderId: folder.id,
      folderPath: folder.path,
      folderWebUrl: folder.webUrl,
      customPath: store.projectOneDriveFolders?.[projectId] || "",
      files,
    });
  } catch (err: any) {
    console.error("OneDrive list files error:", err);
    res.status(500).json({ success: false, configured: true, error: err?.message || "OneDrive fout" });
  }
});

app.post("/api/onedrive/project/:projectId/upload-session", async (req, res) => {
  try {
    const cfg = getOneDriveConfig();
    if (!cfg.configured) {
      return res.status(400).json({ success: false, error: "OneDrive is nog niet ingesteld" });
    }
    const { projectId } = req.params;
    const { clientName, projectName, fileName } = req.body || {};
    if (!fileName) return res.status(400).json({ success: false, error: "Bestandsnaam ontbreekt" });

    const safeFile = sanitizeOneDriveSegment(String(fileName), `bestand-${Date.now()}`);
    const segments = resolveProjectOneDriveSegments(
      projectId,
      String(clientName || "Klant"),
      String(projectName || "Project"),
      cfg.rootFolder
    );

    const token = await getOneDriveAccessToken();
    const folder = await ensureOneDriveFolderPath(cfg.userEmail, token, segments);

    const sessRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${folder.id}:/${encodeURIComponent(safeFile)}:/createUploadSession`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item: {
            "@microsoft.graph.conflictBehavior": "rename",
            name: safeFile,
          },
        }),
      }
    );
    const sessJson: any = await sessRes.json();
    if (!sessRes.ok || !sessJson.uploadUrl) {
      return res.status(500).json({
        success: false,
        error: sessJson?.error?.message || "Kon OneDrive upload-sessie niet starten",
      });
    }

    res.json({
      success: true,
      uploadUrl: sessJson.uploadUrl,
      expirationDateTime: sessJson.expirationDateTime,
      folderPath: folder.path,
    });
  } catch (err: any) {
    console.error("OneDrive upload session error:", err);
    res.status(500).json({ success: false, error: err?.message || "Upload sessie fout" });
  }
});

app.get("/api/onedrive/file/:itemId/stream", async (req, res) => {
  try {
    const cfg = getOneDriveConfig();
    if (!cfg.configured) return res.status(400).send("OneDrive niet geconfigureerd");
    const { itemId } = req.params;
    const forceDownload = req.query.download === "1" || req.query.download === "true";
    const token = await getOneDriveAccessToken();

    // IMPORTANT: omit $select so Microsoft Graph includes the @microsoft.graph.downloadUrl annotation
    const metaRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${encodeURIComponent(itemId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const metaJson: any = await metaRes.json();
    const dlUrl = metaJson?.["@microsoft.graph.downloadUrl"];
    if (!metaRes.ok || !dlUrl) {
      return res.status(404).send("Bestand niet gevonden in OneDrive");
    }

    const mimeType = metaJson.file?.mimeType || "application/octet-stream";
    const isPdf = mimeType.toLowerCase() === "application/pdf" || /\.pdf$/i.test(String(metaJson.name || ""));

    // Zero server bandwidth for downloads, photos & 4K videos: redirect directly to Microsoft's CDN!
    // Only proxy PDFs inline so browser iframes render them instead of forcing attachment download.
    if (forceDownload || !isPdf) {
      return res.redirect(302, dlUrl);
    }

    // Inline PDF stream
    const fileRes = await fetch(dlUrl);
    if (!fileRes.ok) {
      return res.redirect(302, dlUrl);
    }

    const safeName = String(metaJson.name || "document.pdf").replace(/["\r\n]/g, "");
    res.status(200);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, max-age=300");
    const contentLength = fileRes.headers.get("content-length");
    if (contentLength) res.setHeader("Content-Length", contentLength);

    if (fileRes.body) {
      const { Readable } = await import("stream");
      Readable.fromWeb(fileRes.body as any).pipe(res);
    } else {
      const buf = Buffer.from(await fileRes.arrayBuffer());
      res.end(buf);
    }
  } catch (err: any) {
    console.error("OneDrive stream error:", err);
    res.status(500).send(err?.message || "Fout bij ophalen OneDrive bestand");
  }
});

app.delete("/api/onedrive/file/:itemId", async (req, res) => {
  try {
    const cfg = getOneDriveConfig();
    if (!cfg.configured) return res.status(400).json({ success: false, error: "OneDrive niet geconfigureerd" });
    const { itemId } = req.params;
    const token = await getOneDriveAccessToken();
    const delRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items/${encodeURIComponent(itemId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!delRes.ok && delRes.status !== 204) {
      const errJson: any = await delRes.json().catch(() => ({}));
      return res.status(500).json({ success: false, error: errJson?.error?.message || "Kon bestand niet verwijderen" });
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Verwijderen mislukt" });
  }
});

// BTW Kwartaalcheck Periods API
app.get("/api/portal/btw", (_req, res) => {
  const s = readPortalStore();
  res.json({ success: true, btwPeriods: s.btwPeriods || {}, socialContribution: s.socialContribution || 0 });
});

app.put("/api/portal/btw-social", (req, res) => {
  const amount = Number(req.body?.amount);
  if (!(amount >= 0)) return res.status(400).json({ success: false, error: "Ongeldig bedrag" });
  updatePortalStore((s) => ({ ...s, socialContribution: amount }));
  res.json({ success: true, socialContribution: amount });
});

app.put("/api/portal/btw/:periodId", (req, res) => {
  const { periodId } = req.params;
  const body = req.body || {};
  const period: BtwPeriod = {
    id: periodId,
    label: String(body.label || periodId),
    year: Number(body.year) || new Date().getFullYear(),
    quarter: Number(body.quarter) || 1,
    incomes: Array.isArray(body.incomes) ? body.incomes : [],
    costs: Array.isArray(body.costs) ? body.costs : [],
    dismissedBillitIds: Array.isArray(body.dismissedBillitIds) ? body.dismissedBillitIds : [],
    notes: String(body.notes || ""),
    ...(Number(body.socialAmount) >= 0 && body.socialAmount != null ? { socialAmount: Number(body.socialAmount) } : {}),
    socialPaid: Boolean(body.socialPaid),
    updatedAt: new Date().toISOString(),
  };
  const next = updatePortalStore((s) => ({
    ...s,
    btwPeriods: { ...(s.btwPeriods || {}), [periodId]: period },
  }));
  res.json({ success: true, period, btwPeriods: next.btwPeriods });
});

app.delete("/api/portal/btw/:periodId", (req, res) => {
  const { periodId } = req.params;
  const next = updatePortalStore((s) => {
    const copy = { ...(s.btwPeriods || {}) };
    delete copy[periodId];
    return { ...s, btwPeriods: copy };
  });
  res.json({ success: true, btwPeriods: next.btwPeriods });
});


// ============================================================================
// BUFFER GRAPHQL API (Social Media Contentkalender + Klant Goedkeuring)
// ============================================================================
function readAppSettingsSafe(): Record<string, any> {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8")) || {};
    }
  } catch {
    // ignore
  }
  return {};
}

function writeAppSettingsSafe(patch: Record<string, any>) {
  const current = readAppSettingsSafe();
  const next = { ...current, ...patch };
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2));
  syncSettingsToCloud(next);
  return next;
}

registerGranolaRoutes(app, {
  readSettings: readAppSettingsSafe,
  writeSettings: writeAppSettingsSafe,
  getAiConfig: getEffectiveAiConfig,
  parseJson: extractJsonObject,
});

function getBufferConfig() {
  const s = readAppSettingsSafe();
  return {
    apiKey: String(s.buffer_api_key || process.env.BUFFER_API_KEY || "").trim(),
    organizationId: String(s.buffer_org_id || "").trim(),
    organizationName: String(s.buffer_org_name || "").trim(),
  };
}

async function bufferGraphQL(apiKey: string, query: string, variables?: Record<string, any>) {
  const resp = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(variables ? { query, variables } : { query }),
  });
  const json: any = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(json?.errors?.[0]?.message || json?.message || `Buffer HTTP ${resp.status}`);
  }
  if (Array.isArray(json?.errors) && json.errors.length > 0) {
    throw new Error(json.errors[0]?.message || "Buffer GraphQL fout");
  }
  return json?.data || {};
}

async function fetchBufferOrgAndChannels(apiKey: string, existingOrgId?: string) {
  let orgId = existingOrgId || "";
  let orgName = "";
  if (!orgId) {
    const accData = await bufferGraphQL(
      apiKey,
      `query GetOrganizations { account { organizations { id name } } }`
    );
    const orgs = accData?.account?.organizations || [];
    if (orgs.length === 0) {
      throw new Error("Geen Buffer-organisatie gevonden voor deze API-sleutel.");
    }
    orgId = orgs[0].id;
    orgName = orgs[0].name || "Buffer Workspace";
  }

  const chData = await bufferGraphQL(
    apiKey,
    `query GetChannels($orgId: OrganizationId!) {
      channels(input: { organizationId: $orgId }) {
        id
        name
        displayName
        service
        avatar
        isQueuePaused
      }
    }`,
    { orgId }
  );

  const channels = Array.isArray(chData?.channels) ? chData.channels : [];
  return { orgId, orgName, channels };
}

app.get("/api/buffer/status", async (_req, res) => {
  const cfg = getBufferConfig();
  if (!cfg.apiKey) {
    return res.json({ configured: false, organizationName: "", channelsCount: 0 });
  }
  try {
    const { orgId, orgName, channels } = await fetchBufferOrgAndChannels(cfg.apiKey, cfg.organizationId);
    if (orgId && orgId !== cfg.organizationId) {
      writeAppSettingsSafe({ buffer_org_id: orgId, buffer_org_name: orgName || cfg.organizationName });
    }
    res.json({
      configured: true,
      organizationId: orgId,
      organizationName: orgName || cfg.organizationName || "Buffer",
      channelsCount: channels.length,
    });
  } catch (err: any) {
    res.json({
      configured: true,
      error: err?.message || "Kon niet verbinden met Buffer",
      organizationName: cfg.organizationName || "",
      channelsCount: 0,
    });
  }
});

app.post("/api/buffer/config", async (req, res) => {
  const apiKey = String(req.body?.apiKey || "").trim();
  if (!apiKey) {
    return res.status(400).json({ success: false, error: "Vul een geldige Buffer API Key in." });
  }
  try {
    const { orgId, orgName, channels } = await fetchBufferOrgAndChannels(apiKey);
    writeAppSettingsSafe({
      buffer_api_key: apiKey,
      buffer_org_id: orgId,
      buffer_org_name: orgName,
    });
    res.json({
      success: true,
      organizationId: orgId,
      organizationName: orgName,
      channelsCount: channels.length,
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: err?.message || "Buffer API Key ongeldig of niet bereikbaar.",
    });
  }
});

app.delete("/api/buffer/config", (_req, res) => {
  writeAppSettingsSafe({ buffer_api_key: "", buffer_org_id: "", buffer_org_name: "" });
  res.json({ success: true });
});

app.get("/api/buffer/channels", async (_req, res) => {
  const cfg = getBufferConfig();
  if (!cfg.apiKey) {
    return res.json({ success: true, configured: false, channels: [] });
  }
  try {
    const { orgId, orgName, channels } = await fetchBufferOrgAndChannels(cfg.apiKey, cfg.organizationId);
    if (orgId && orgId !== cfg.organizationId) {
      writeAppSettingsSafe({ buffer_org_id: orgId, buffer_org_name: orgName });
    }
    res.json({ success: true, configured: true, channels });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Kon Buffer-kanalen niet ophalen", channels: [] });
  }
});

app.get("/api/buffer/client/:clientId/config", (req, res) => {
  const { clientId } = req.params;
  const store = readPortalStore();
  const channelIds = store.bufferClientChannels?.[clientId] || [];
  res.json({ success: true, clientId, channelIds });
});

app.post("/api/buffer/client/:clientId/config", (req, res) => {
  const { clientId } = req.params;
  const channelIds = Array.isArray(req.body?.channelIds)
    ? req.body.channelIds.map((id: any) => String(id)).filter(Boolean)
    : [];
  updatePortalStore((s) => ({
    ...s,
    bufferClientChannels: {
      ...(s.bufferClientChannels || {}),
      [clientId]: channelIds,
    },
  }));
  res.json({ success: true, clientId, channelIds });
});

app.get("/api/buffer/client/:clientId/posts", async (req, res) => {
  const { clientId } = req.params;
  const store = readPortalStore();
  const channelIds = store.bufferClientChannels?.[clientId] || [];
  const cfg = getBufferConfig();

  if (!cfg.apiKey) {
    return res.json({ success: true, configured: false, channelIds, posts: [], channels: [] });
  }
  if (channelIds.length === 0) {
    return res.json({ success: true, configured: true, channelIds: [], posts: [], channels: [] });
  }

  try {
    const { orgId, channels } = await fetchBufferOrgAndChannels(cfg.apiKey, cfg.organizationId);
    const channelMap = new Map<string, any>();
    channels.forEach((c: any) => channelMap.set(c.id, c));

    const buildPostsQuery = (statuses: string[], direction: "asc" | "desc", firstCount: number) => `
      query GetClientBufferPosts($orgId: OrganizationId!, $channelIds: [ChannelId!]) {
        posts(
          first: ${firstCount}
          input: {
            organizationId: $orgId
            filter: {
              status: [${statuses.join(", ")}]
              channelIds: $channelIds
            }
            sort: [
              { field: dueAt, direction: ${direction} }
            ]
          }
        ) {
          edges {
            node {
              id
              text
              status
              dueAt
              createdAt
              channelId
              assets {
                id
                mimeType
                source
                thumbnail
                type
              }
            }
          }
        }
      }
    `;

    // 1. Fetch ALL upcoming scheduled + draft posts (nearest first, up to 100)
    let upcomingEdges: any[] = [];
    try {
      const upData = await bufferGraphQL(cfg.apiKey, buildPostsQuery(["draft", "scheduled"], "asc", 100), {
        orgId,
        channelIds,
      });
      upcomingEdges = upData?.posts?.edges || [];
    } catch {
      try {
        const upData = await bufferGraphQL(cfg.apiKey, buildPostsQuery(["scheduled"], "asc", 100), {
          orgId,
          channelIds,
        });
        upcomingEdges = upData?.posts?.edges || [];
      } catch (e) {
        console.warn("Buffer upcoming posts query failed:", e);
      }
    }

    // 2. Fetch ONLY the 40 most recent published posts (newest first, NOT 2025!)
    let sentEdges: any[] = [];
    try {
      const sentData = await bufferGraphQL(cfg.apiKey, buildPostsQuery(["sent"], "desc", 40), {
        orgId,
        channelIds,
      });
      sentEdges = sentData?.posts?.edges || [];
    } catch (e) {
      console.warn("Buffer sent posts query failed:", e);
    }

    const seenIds = new Set<string>();
    const allNodes: any[] = [];
    for (const edge of [...upcomingEdges, ...sentEdges]) {
      const node = edge?.node;
      if (node?.id && !seenIds.has(node.id)) {
        seenIds.add(node.id);
        allNodes.push(node);
      }
    }

    const auth: Auth = res.locals.auth;
    const reviews = store.bufferPostReviews || {};
    const posts = allNodes.map((node: any) => {
        const ch = channelMap.get(node.channelId);
        const rev = reviews[node.id];
        return {
          id: node.id,
          text: node.text || "",
          bufferStatus: node.status || "scheduled",
          dueAt: node.dueAt || node.createdAt || null,
          createdAt: node.createdAt || null,
          channelId: node.channelId,
          channelName: ch?.displayName || ch?.name || "Kanaal",
          channelService: ch?.service || "social",
          channelAvatar: ch?.avatar || "",
          assets: Array.isArray(node.assets) ? node.assets : [],
          reviewStatus: rev?.status || "pending",
          reviewUpdatedBy: rev?.updatedBy || null,
          reviewUpdatedAt: rev?.updatedAt || null,
          comments: Array.isArray(rev?.comments) ? rev.comments : [],
          // Bewijst bij het beoordelen dat deze klant deze post echt te zien kreeg
          reviewKey: auth.role === "client" ? sign("review", auth.clientId, node.id) : undefined,
        };
      });

    const linkedChannels = channels.filter((c: any) => channelIds.includes(c.id));
    res.json({ success: true, configured: true, channelIds, channels: linkedChannels, posts });
  } catch (err: any) {
    console.error("Buffer posts fetch error:", err);
    res.status(500).json({
      success: false,
      configured: true,
      channelIds,
      error: err?.message || "Kon posts niet ophalen uit Buffer",
      posts: [],
    });
  }
});

app.post("/api/buffer/post/:postId/review", (req, res) => {
  const { postId } = req.params;
  const { status, commentText, author, authorRole } = req.body || {};
  const validStatus =
    status === "approved" || status === "changes_requested" || status === "pending"
      ? status
      : undefined;

  let savedReview: any = null;
  updatePortalStore((s) => {
    const existing = s.bufferPostReviews?.[postId] || {
      postId,
      status: "pending" as const,
      updatedAt: new Date().toISOString(),
      comments: [],
    };
    const nextComments = [...(existing.comments || [])];
    if (commentText && String(commentText).trim()) {
      nextComments.push({
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: String(author || (authorRole === "agency" ? "Studio Graaf" : "Klant")),
        authorRole: authorRole === "agency" ? "agency" : "client",
        text: String(commentText).trim(),
        createdAt: new Date().toISOString(),
      });
    }
    savedReview = {
      ...existing,
      status: validStatus ?? existing.status,
      updatedBy: author ? String(author) : existing.updatedBy,
      updatedAt: new Date().toISOString(),
      comments: nextComments,
    };
    return {
      ...s,
      bufferPostReviews: {
        ...(s.bufferPostReviews || {}),
        [postId]: savedReview,
      },
    };
  });

  // Notify Studio Graaf internally when a client approves, requests changes, or comments on a social post
  if (authorRole !== "agency" && (validStatus === "approved" || validStatus === "changes_requested" || (commentText && String(commentText).trim()))) {
    const statusText =
      validStatus === "approved"
        ? "Goedgekeurd"
        : validStatus === "changes_requested"
          ? "Aanpassing gevraagd"
          : "Nieuwe opmerking";
    const who = String(author || "Klant");
    sendInternalNotification(
      `[Contentkalender] ${statusText} door ${who}`,
      `<h3>Social Media Contentkalender Update</h3>
       <p><strong>Klant:</strong> ${escapeHtml(who)}</p>
       <p><strong>Actie:</strong> ${statusText}</p>
       ${commentText ? `<p><strong>Opmerking:</strong><br/>${escapeHtml(commentText).replace(/\n/g, "<br/>")}</p>` : ""}
       <p style="color:#64748b;font-size:12px;">Buffer Post ID: ${escapeHtml(postId)}</p>`
    ).catch(() => {});
  }

  res.json({ success: true, review: savedReview });
});

app.post("/api/portal/notify-event", (req, res) => {
  const { type, clientName, title, description, ticketType } = req.body || {};
  if (type === "ticket_created" || type === "ticket_updated") {
    const isNew = type === "ticket_created";
    sendInternalNotification(
      `${isNew ? "Nieuw ticket" : "Ticket aangepast"} van ${clientName || "klant"}: ${title || "zonder titel"}`,
      internalMail(isNew ? "Een klant heeft een ticket aangemaakt" : "Een klant heeft een ticket aangepast", [
        ["Klant", clientName || "Onbekend"],
        ["Onderwerp", title],
        ["Soort", ticketType],
        ["Beschrijving", description],
      ]),
      GERARD
    );
  }
  res.json({ success: true });
});

registerProjectRoutes(app, supabaseAdmin);

/** PowerPoint naar PDF via OneDrive: het bestand staat daar enkel tijdens het omzetten. */
async function convertPresentationToPdf(file: Buffer, fileName: string): Promise<Buffer> {
  const fail = (userMessage: string) => Object.assign(new Error(userMessage), { userMessage });
  const cfg = getOneDriveConfig();
  if (!cfg.configured) throw fail("PowerPoint omzetten lukt enkel met de OneDrive-koppeling. Sla de presentatie op als PDF en upload die.");
  const token = await getOneDriveAccessToken();
  const headers = { Authorization: `Bearer ${token}` };
  const folder = await ensureOneDriveFolderPath(cfg.userEmail, token, [cfg.rootFolder, "_Omzetten"].filter(Boolean));
  const items = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.userEmail)}/drive/items`;
  const session = await fetch(`${items}/${folder.id}:/${encodeURIComponent(`${Date.now()}-${fileName.replace(/[^\w.-]+/g, "_")}`)}:/createUploadSession`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: "{}",
  }).then((r) => r.json() as any);
  if (!session?.uploadUrl) throw fail("De PowerPoint kon niet omgezet worden. Sla ze op als PDF en upload die.");
  const uploaded: any = await fetch(session.uploadUrl, {
    method: "PUT",
    headers: { "Content-Range": `bytes 0-${file.length - 1}/${file.length}` },
    body: file,
  }).then((r) => r.json());
  if (!uploaded?.id) throw fail("De PowerPoint kon niet omgezet worden. Sla ze op als PDF en upload die.");
  try {
    const pdf = await fetch(`${items}/${uploaded.id}/content?format=pdf`, { headers });
    if (!pdf.ok) throw fail("De PowerPoint kon niet omgezet worden. Sla ze op als PDF en upload die.");
    return Buffer.from(await pdf.arrayBuffer());
  } finally {
    fetch(`${items}/${uploaded.id}`, { method: "DELETE", headers }).catch(() => {});
  }
}

async function startServer() {
  // Hydrate or back up portal_store.json & app_settings.json to private Supabase Storage
  // so Render redeploys never lose OneDrive, Buffer, Teamleader, credits, phases, notes, or reviews.
  await initCloudStateSync(supabaseAdmin, SETTINGS_FILE);

  app.use(blockPrivateFiles);

  // Vite middleware in development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Studio Graaf server active on http://0.0.0.0:${PORT}`);
    // Alleen online: anders zou een lokale server klanten een tweede keer mailen
    if (process.env.RENDER) {
      startDeadlineReminders(supabaseAdmin);
      getTransporter()
        .then((mailer) => mailer.verify())
        .then(() => console.log("[Mail] Verbinding met de mailserver werkt"))
        .catch((e) => console.error("[Mail] Geen verbinding met de mailserver:", e?.message));
    }
  });
}

startServer();
