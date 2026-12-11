import nodemailer, { type Transporter } from "nodemailer";
import { APP_NAME } from "./config";
import { env } from "./env";

/**
 * Outgoing email over SMTP, which every provider supports (Resend, Postmark,
 * AWS SES, Mailgun, Gmail…). Configure with:
 *   SMTP_URL   = smtps://user:password@smtp.example.com:465
 *   EMAIL_FROM = "Lumen <photos@example.com>"
 * Without SMTP_URL, emails are printed to the server log instead, so every
 * flow still works locally.
 */
const g = globalThis as unknown as { lumenMailer?: Transporter | null };

function mailer(): Transporter | null {
  if (g.lumenMailer === undefined) {
    const url = env("SMTP_URL");
    g.lumenMailer = url ? nodemailer.createTransport(url) : null;
  }
  return g.lumenMailer;
}

export function emailEnabled() {
  return !!env("SMTP_URL");
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export type EmailMessage = { to: string; subject: string; heading: string; body: string[]; cta?: { label: string; url: string }; footer?: string };

function render(m: EmailMessage) {
  const text = [m.heading, "", ...m.body, ...(m.cta ? ["", `${m.cta.label}: ${m.cta.url}`] : []), ...(m.footer ? ["", m.footer] : [])].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#F6F2EC;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1B1A18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#FBF9F5;border:1px solid #E2DBD0;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td style="padding:36px">
<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-weight:400;font-size:28px;line-height:1.2">${escapeHtml(m.heading)}</h1>
${m.body.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#4A4741">${escapeHtml(p)}</p>`).join("")}
${m.cta ? `<p style="margin:28px 0 8px"><a href="${escapeHtml(m.cta.url)}" style="display:inline-block;background:#A4472A;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:15px">${escapeHtml(m.cta.label)}</a></p>` : ""}
${m.footer ? `<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#8A857C">${escapeHtml(m.footer)}</p>` : ""}
</td></tr></table>
<p style="font-size:12px;color:#8A857C;margin-top:16px">Sent with ${APP_NAME}</p>
</td></tr></table></body></html>`;
  return { text, html };
}

/** Send, or log when SMTP isn't configured. Never throws: email is best-effort. */
export async function sendEmail(m: EmailMessage): Promise<boolean> {
  const { text, html } = render(m);
  const t = mailer();
  if (!t) {
    console.info(`[email:not-sent] SMTP_URL is not set. To: ${m.to} | ${m.subject}\n${text}\n`);
    return false;
  }
  try {
    await t.sendMail({ from: env("EMAIL_FROM") ?? `${APP_NAME} <no-reply@localhost>`, to: m.to, subject: m.subject, text, html });
    return true;
  } catch (e) {
    console.error("[email] send failed:", (e as Error).message);
    return false;
  }
}
