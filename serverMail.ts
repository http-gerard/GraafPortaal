import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";
import { getSignatures, renderMail, type MailBrand } from "./src/lib/emailTemplate";
import { escapeHtml } from "./serverAuth";

export const GERARD = "gerard@studio-graaf.be";
export const WARRE = "warre@studio-graaf.be";
/** Vast adres van het portaal. Render geeft zelf alleen het onrender.com-adres door; met APP_URL kan het anders. */
export const PORTAL_URL = (process.env.APP_URL || "https://portaal.studio-graaf.be").replace(/\/+$/, "");
/** Online altijd het vaste adres, lokaal het adres waarop je aan het testen bent. */
export const portalUrlFor = (localUrl?: string) => (process.env.RENDER ? PORTAL_URL : localUrl || PORTAL_URL);

let transporter: any = null;

export async function getTransporter() {
  if (transporter) return transporter;

  // Als er ECHTE smtp gegevens in de .env staan, gebruik die:
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || "587"),
      secure: process.env.SMTP_SECURE === "true",
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    return transporter;
  }

  // Anders: Maak automatisch een tijdelijk test-account aan (Ethereal)
  console.log("Geen SMTP_HOST gevonden in .env. Bezig met aanmaken van een Ethereal test-account...");
  const testAccount = await nodemailer.createTestAccount();
  transporter = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    auth: { user: testAccount.user, pass: testAccount.pass },
  });
  console.log("Test-account aangemaakt! URL voor inbox: https://ethereal.email/login");
  return transporter;
}

export async function sendMail(mail: { to: string; subject: string; html: string; cc?: string; bcc?: string; replyTo?: string; attachments?: { filename: string; path: string; cid: string }[] }) {
  const mailer = await getTransporter();
  // Regeleindes in een onderwerp (bv. uit een ticketnaam) horen daar niet
  const subject = mail.subject.replace(/[\r\n]+/g, " ");
  return mailer.sendMail({ from: process.env.SMTP_FROM || `"Studio Graaf" <${GERARD}>`, ...mail, subject });
}

/** Interne melding. Geeft terug of de mail vertrokken is; een mislukte mail mag nooit een actie blokkeren. */
export async function sendInternalNotification(subject: string, html: string, to = "portaal@studio-graaf.be"): Promise<boolean> {
  try {
    await sendMail({ to, subject, html });
    console.log("[Mail] Interne melding verstuurd:", subject);
    return true;
  } catch (err) {
    console.error("[Mail] Interne melding mislukt:", subject, err);
    return false;
  }
}

/** Opmaak voor interne meldingen: titel, rijen met label en waarde, en een link naar het portaal. */
export const internalMail = (title: string, rows: [string, unknown][]) => `
<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#15150f;max-width:600px;">
  <h3 style="margin:0 0 12px;">${escapeHtml(title)}</h3>
  ${rows
    .filter(([, value]) => value)
    .map(([label, value]) => `<p style="margin:0 0 8px;"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value).replace(/\n/g, "<br/>")}</p>`)
    .join("")}
  <p style="margin-top:16px;"><a href="${PORTAL_URL}" style="color:#15150f;">Open het portaal</a></p>
</div>`;

export function readMailSettings(): Record<string, any> {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "app_settings.json"), "utf8")) || {};
  } catch {
    return {};
  }
}

// Het logo reist mee in de mail: zo verschijnt het ook als het portaal op dat moment slaapt
const LOGO_CID = "logo@studio-graaf";

/** Mail naar een klant in de huisstijl. Antwoorden komen bij Gérard terecht. */
export function sendClientMail(
  to: string,
  subject: string,
  message: string,
  buttonLabel: string,
  brand: Omit<MailBrand, "logoSrc">
) {
  const [signature] = getSignatures(readMailSettings());
  return sendMail({
    to,
    subject,
    html: renderMail({ message, signature, buttonLabel, brand: { ...brand, logoSrc: `cid:${LOGO_CID}` } }),
    attachments: [{ filename: "studio-graaf.png", path: path.join(process.cwd(), "public/logo.png"), cid: LOGO_CID }],
    replyTo: signature?.email || GERARD,
  });
}
