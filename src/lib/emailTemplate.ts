/** Opmaak van alle mails van Studio Graaf. Wordt door de app én de server gebruikt. */

export interface MailSignature {
  name: string;
  role: string;
  phone: string;
  email: string;
}

export const DEFAULT_SIGNATURES: MailSignature[] = [
  { name: 'Gérard van den Eynde', role: 'Co-founder', phone: '+32 491 41 08 95', email: 'gerard@studio-graaf.be' },
  { name: 'Warre Geerts', role: 'Co-founder', phone: '+32 492 02 87 26', email: 'warre@studio-graaf.be' },
];

export const DEFAULT_QUOTE_SUBJECT = 'Offerte Studio Graaf {offerte_nummer}';
export const DEFAULT_QUOTE_BODY =
  'Beste {klantnaam},\n\nHierbij sturen we je met veel plezier ons voorstel.\n\nJe kunt de offerte online bekijken, downloaden en meteen digitaal ondertekenen:\n{portaal_link}\n\nHeb je vragen? Antwoord gerust op deze mail.\n\nMet vriendelijke groet,';

export const DEFAULT_INVITE_SUBJECT = 'Welkom bij Studio Graaf! Jouw persoonlijke portaal';
export const DEFAULT_INVITE_BODY =
  'Beste {klantnaam},\n\nWe hebben een persoonlijk portaal voor je klaargezet. Daar volg je je project, vind je je bestanden terug en geef je vragen of aanpassingen door.\n\nKlik op de knop om je account te activeren. De link is persoonlijk en maar beperkt geldig.\n{portaal_link}\n\nTot binnenkort!\n\nMet vriendelijke groet,';

export const getSignatures = (settings: any): MailSignature[] =>
  Array.isArray(settings?.graaf_mail_signatures) && settings.graaf_mail_signatures.length > 0
    ? settings.graaf_mail_signatures
    : DEFAULT_SIGNATURES;

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Vult {plaatshouders} in; onbekende plaatshouders blijven staan. */
export const fillTemplate = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);

export const renderSignature = (s: MailSignature) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;border-collapse:collapse;">
  <tr>
    <td width="4" bgcolor="#c1ed00" style="width:4px;background-color:#c1ed00;font-size:0;line-height:0;">&nbsp;</td>
    <td width="14" style="width:14px;font-size:0;line-height:0;">&nbsp;</td>
    <td style="padding:2px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#15150f;">
      <div style="font-size:15px;line-height:1.3;font-weight:700;">${esc(s.name)}</div>
      <div style="color:#6b6b60;margin-top:1px;">${esc(s.role)}</div>
      <div style="margin-top:8px;">Studio Graaf VOF</div>
      <div style="margin-top:3px;">${[
        s.phone && `<a href="tel:${esc(s.phone.replace(/[^+\d]/g, ''))}" style="color:#15150f;text-decoration:none;">${esc(s.phone)}</a>`,
        s.email && `<a href="mailto:${esc(s.email)}" style="color:#15150f;text-decoration:none;">${esc(s.email)}</a>`,
        '<a href="https://studio-graaf.be/" style="color:#15150f;text-decoration:none;">studio-graaf.be</a>',
      ]
        .filter(Boolean)
        .join(' &nbsp;·&nbsp; ')}</div>
      <div style="font-size:10px;color:#767676;">Studio Graaf VOF — Herselt — KBO BE 1035.446.987</div>
    </td>
  </tr>
</table>`;

const renderButton = (url: string, label: string) => `
<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:12px 0;">
  <tr>
    <td bgcolor="#c1ed00" style="border-radius:6px;">
      <a href="${url}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#15150f;text-decoration:none;">${esc(label)}</a>
    </td>
  </tr>
</table>`;

/** Gewone tekst naar een mail: regeleindes blijven, een link wordt een knop, de handtekening komt eronder. */
export function renderMail({
  message,
  signature,
  buttonLabel = 'Bekijk de offerte',
}: {
  message: string;
  signature?: MailSignature;
  buttonLabel?: string;
}) {
  // Oudere sjablonen eindigen op "Team Studio Graaf"; daar staat nu de handtekening
  const text = signature ? message.replace(/\s*(Het\s+)?Team Studio Graaf\s*$/i, '') : message;
  const body = text
    .trim()
    .split(/(https?:\/\/\S+)/g)
    .map((part, i) => (i % 2 ? renderButton(esc(part), buttonLabel) : esc(part.replace(/^\n|\n$/g, '')).replace(/\n/g, '<br/>')))
    .join('');

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#ffffff;">
  <div style="max-width:600px;padding:24px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#15150f;">
    ${body}
    ${signature ? renderSignature(signature) : ''}
  </div>
</body>
</html>`;
}
