import crypto from "crypto";
import express, { type Express } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "./serverAuth";
import { oneOffTotal } from "./src/offertool/utils/quote";
import { internalMail, PORTAL_URL, sendClientMail, sendInternalNotification, WARRE } from "./serverMail";

/**
 * Offertes opslaan en ondertekenen.
 *
 * De kolom `digital_signature` is de bron voor een handtekening. `full_data`
 * wordt door de browser en de leesstatistieken in zijn geheel overschreven en
 * kan dus een oude versie zonder handtekening bevatten.
 */

const BUCKET = "offerte-presentaties";
const PRESENTATION_TYPES = { pdf: "application/pdf", html: "text/html; charset=utf-8" } as const;

export function mergeSignature(row: any) {
  if (!row?.full_data) return null;
  if (!row.digital_signature) return row.full_data;
  return { ...row.full_data, status: "akkoord", digitalSignature: row.digital_signature };
}

// Schrijfacties op dezelfde offerte na elkaar, zodat ze elkaar niet overschrijven
const queues = new Map<string, Promise<unknown>>();
export function withQuoteLock<T>(quoteId: string, action: () => Promise<T>): Promise<T> {
  const run = (queues.get(quoteId) || Promise.resolve()).catch(() => {}).then(action);
  queues.set(quoteId, run);
  run.catch(() => {}).finally(() => queues.get(quoteId) === run && queues.delete(quoteId));
  return run;
}

export async function readQuote(supabase: SupabaseClient, quoteId: string) {
  const { data, error } = await supabase
    .from("quotes")
    .select("full_data, digital_signature")
    .eq("id", quoteId)
    .maybeSingle();
  if (error) throw error;
  return mergeSignature(data);
}

const text = (value: unknown, max = 200) => String(value ?? "").trim().slice(0, max);

function cleanSignature(input: any) {
  const image = typeof input?.signatureImage === "string" ? input.signatureImage : "";
  const isValidImage = (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image) && image.length < 1_500_000) || /^typed:.{1,200}$/.test(image);
  return {
    signedBy: text(input?.signedBy),
    jobTitle: text(input?.jobTitle),
    email: text(input?.email),
    signedAt: new Date().toISOString(),
    signatureImage: isValidImage ? image : "",
    termsAccepted: true,
    confirmationSentToClient: false,
    confirmationSentToStudioGraaf: true,
  };
}

const euro = (amount: number) =>
  `€ ${amount.toLocaleString("nl-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Bevestiging voor wie tekende. Lukt het, dan staat dat ook bij de handtekening. */
async function confirmToSigner(supabase: SupabaseClient, quoteId: string, quote: any) {
  const signature = quote.digitalSignature;
  const signedAt = new Date(signature.signedAt).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" });
  const monthly = (quote.items || [])
    .filter((i: any) => i.selected && i.billingType === "monthly")
    .reduce((sum: number, i: any) => sum + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
  const oneOff = oneOffTotal(quote);
  const details = [
    `Offerte: ${[quote.quoteNumber, quote.projectName].filter(Boolean).join(" – ")}`,
    oneOff > 0 && `Eenmalig: ${euro(oneOff)} excl. btw`,
    monthly > 0 && `Maandelijks: ${euro(monthly)} excl. btw`,
    `Ondertekend door: ${signature.signedBy}`,
    `Tijdstip: ${signedAt}`,
  ].filter(Boolean);
  await sendClientMail(
    signature.email,
    `Bevestiging: offerte ${quote.quoteNumber || ""} is ondertekend`.replace("  ", " "),
    `Beste ${signature.signedBy},\n\nBedankt voor je vertrouwen. We hebben je handtekening goed ontvangen.\n\n${details.join("\n")}\n\nJe kunt de ondertekende offerte altijd opnieuw bekijken en downloaden:\n${PORTAL_URL}/?quoteId=${quoteId}&view=client\n\nWe nemen snel contact met je op om te starten. Vragen? Antwoord gerust op deze mail.\n\nMet vriendelijke groet,`,
    "Bekijk de offerte",
    { eyebrow: "Bevestiging", title: "Je offerte is ondertekend" }
  );
  await withQuoteLock(quoteId, async () => {
    const current = await readQuote(supabase, quoteId);
    if (!current?.digitalSignature) return;
    const confirmed = { ...current.digitalSignature, confirmationSentToClient: true };
    const { error } = await supabase
      .from("quotes")
      .update({ digital_signature: confirmed, full_data: { ...current, digitalSignature: confirmed } })
      .eq("id", quoteId);
    if (error) throw error;
  });
}

interface Options {
  supabase: SupabaseClient | null;
  onSigned: (quote: any) => Promise<unknown>;
  convertToPdf: (file: Buffer, fileName: string) => Promise<Buffer>;
}

export function registerQuoteRoutes(app: Express, { supabase, onSigned, convertToPdf }: Options) {
  // Openbare route: een bestaande handtekening mag nooit overschreven worden
  app.post("/api/signature/notify", async (req, res) => {
    const { quoteId, signatureData } = req.body || {};
    const signature = cleanSignature(signatureData);
    if (!isUuid(quoteId) || !signature.signedBy || !signature.email) {
      return res.status(400).json({ success: false, error: "Naam, e-mailadres of offerte ontbreekt" });
    }
    if (!supabase) return res.status(503).json({ success: false, error: "De database is niet bereikbaar" });

    try {
      const result = await withQuoteLock(quoteId, async () => {
        const current = await readQuote(supabase, quoteId);
        if (!current) return { status: 404, error: "Offerte niet gevonden" };
        if (current.digitalSignature) return { status: 409, error: "Deze offerte is al ondertekend" };

        const quote = { ...current, status: "akkoord", generalTermsAccepted: true, digitalSignature: signature };
        if (Array.isArray(quote.analytics?.events)) {
          const event = {
            id: `evt-${Date.now()}`,
            timestamp: new Date().toLocaleString("nl-BE", { timeZone: "Europe/Brussels", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
            action: `Offerte ondertekend door ${signature.signedBy}`,
            device: quote.analytics.lastDevice || "",
            location: "",
            icon: "CheckCircle2",
            createdAtMs: Date.now(),
          };
          quote.analytics = { ...quote.analytics, events: [event, ...quote.analytics.events].slice(0, 50) };
        }
        const { data, error } = await supabase
          .from("quotes")
          .update({ status: "akkoord", digital_signature: signature, full_data: quote })
          .eq("id", quoteId)
          .is("digital_signature", null)
          .select("id");
        if (error) throw error;
        if (!data?.length) return { status: 409, error: "Deze offerte is al ondertekend" };
        return { status: 200, quote };
      });

      if (!result.quote) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, signature });

      const { quote } = result;
      confirmToSigner(supabase, quoteId, quote).catch((e) => console.error("[Offerte] Bevestiging aan de klant mislukt:", e));
      onSigned(quote).catch((e) => console.error("[Offerte] Vervolgstap na ondertekening mislukt:", e));
      sendInternalNotification(
        `Offerte getekend: ${quote.client?.companyName || signature.signedBy} (${quote.quoteNumber || "zonder nummer"})`,
        internalMail("Een offerte is getekend", [
          ["Offerte", `${quote.quoteNumber || ""} ${quote.projectName || ""}`.trim()],
          ["Klant", quote.client?.companyName],
          ["Getekend door", [signature.signedBy, signature.jobTitle].filter(Boolean).join(", ")],
          ["E-mailadres", signature.email],
          ["Tijdstip", new Date(signature.signedAt).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long", timeStyle: "short" })],
        ]),
        WARRE
      );
    } catch (err) {
      console.error("[Offerte] Handtekening opslaan mislukt:", err);
      res.status(500).json({ success: false, error: "De handtekening kon niet opgeslagen worden. Probeer het opnieuw." });
    }
  });

  app.get("/api/quotes/signed", async (_req, res) => {
    if (!supabase) return res.json({ success: true, quotes: [] });
    const { data, error } = await supabase
      .from("quotes")
      .select("full_data, digital_signature")
      .not("digital_signature", "is", null);
    if (error) return res.status(500).json({ success: false, error: "Kon getekende offertes niet laden" });
    res.json({ success: true, quotes: (data || []).map(mergeSignature).filter(Boolean) });
  });

  // --- Eigen presentatie (bv. gemaakt in Claude) in plaats van die van het portaal ---

  let bucketReady = false;
  const ensureBucket = async () => {
    if (bucketReady) return;
    const { data } = await supabase!.storage.getBucket(BUCKET);
    if (!data) {
      const { error } = await supabase!.storage.createBucket(BUCKET, { public: false });
      if (error && !/exist/i.test(error.message)) throw error;
    }
    bucketReady = true;
  };

  app.post("/api/quotes/:quoteId/presentation", express.raw({ type: "application/octet-stream", limit: "45mb" }), async (req, res) => {
    const { quoteId } = req.params;
    const fileName = text(req.query.name, 150) || "presentatie.pdf";
    const extension = fileName.split(".").pop()?.toLowerCase();
    if (!isUuid(quoteId) || !Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ success: false, error: "Geen bestand ontvangen" });
    }
    if (!supabase) return res.status(503).json({ success: false, error: "De opslag is niet bereikbaar" });

    let file: Buffer = req.body;
    let type: keyof typeof PRESENTATION_TYPES;
    if (extension === "html" || extension === "htm") type = "html";
    else if (extension === "pdf" || extension === "pptx") type = "pdf";
    else return res.status(400).json({ success: false, error: "Kies een PDF-, PowerPoint- of HTML-bestand" });

    try {
      if (extension === "pptx") file = await convertToPdf(file, fileName);
      if (type === "pdf" && !file.subarray(0, 1024).includes("%PDF-")) {
        return res.status(400).json({ success: false, error: "Dit is geen geldige PDF" });
      }
      await ensureBucket();
      const path = `${quoteId}/${crypto.randomUUID()}.${type}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: PRESENTATION_TYPES[type] });
      if (error) throw error;
      res.json({ success: true, presentation: { path, type, fileName, uploadedAt: new Date().toISOString() } });
    } catch (err: any) {
      console.error("[Offerte] Presentatie uploaden mislukt:", err);
      res.status(500).json({ success: false, error: err?.userMessage || "Uploaden is mislukt. Probeer het opnieuw." });
    }
  });

  // Openbaar, net als de offerte zelf: wie de link heeft, mag de presentatie zien
  app.get("/api/quotes/:quoteId/presentation", async (req, res) => {
    try {
      const quote = supabase && (await readQuote(supabase, req.params.quoteId));
      const presentation = quote?.customPresentation;
      const type = presentation?.type as keyof typeof PRESENTATION_TYPES;
      if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|html)$/i.test(presentation?.path || "") || !PRESENTATION_TYPES[type]) {
        return res.status(404).json({ success: false, error: "Geen presentatie gevonden" });
      }
      const { data, error } = await supabase!.storage.from(BUCKET).download(presentation.path);
      if (error) throw error;
      res.setHeader("Content-Type", PRESENTATION_TYPES[type]);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=300");
      // Een geüploade pagina draait afgeschermd en kan niet bij het portaal of de login
      if (type === "html") res.setHeader("Content-Security-Policy", "sandbox allow-scripts allow-popups");
      res.send(Buffer.from(await data.arrayBuffer()));
    } catch (err) {
      console.error("[Offerte] Presentatie laden mislukt:", err);
      res.status(500).json({ success: false, error: "Kon de presentatie niet laden" });
    }
  });
}
