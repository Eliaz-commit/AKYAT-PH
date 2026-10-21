// Emails waiting notifications through Resend. pg_cron calls this with the project secret
// key, at most once a minute and only when something is waiting
// (migration 20261022000400_notifications.sql).
//
// Secrets: RESEND_API_KEY (required to send), NOTIFICATION_EMAIL_FROM (defaults to
// Resend's test sender, which only delivers to the Resend account's own address), and
// PUBLIC_SITE_URL for the links. Without RESEND_API_KEY, waiting emails are skipped; the
// notifications still show in the app.
//
// Never log addresses or notification text: counts and error codes only.

import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

const BATCH = 50;

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const resendKey = Deno.env.get("RESEND_API_KEY");
const from = Deno.env.get("NOTIFICATION_EMAIL_FROM") ?? "AkyatPH <onboarding@resend.dev>";
const siteUrl = (Deno.env.get("PUBLIC_SITE_URL") ?? "http://localhost:3000").replace(/\/$/, "");

type Email = {
  id: string;
  email: string;
  full_name: string;
  title: string;
  body: string | null;
  link: string | null;
};

// pg_cron sends the project's secret key, which isn't a JWT, so the gateway doesn't
// verify it (verify_jwt = false in config.toml). Only that key may send.
function isServiceRole(req: Request): boolean {
  const given = new TextEncoder().encode(req.headers.get("Authorization") ?? "");
  const expected = new TextEncoder().encode(`Bearer ${serviceKey}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function render(n: Email) {
  const link = `${siteUrl}${n.link ?? "/notifications"}`;
  const settings = `${siteUrl}/account`;
  const greeting = n.full_name ? `Hi ${n.full_name.split(" ")[0]},` : "Hi,";
  const text = [
    greeting,
    "",
    n.title,
    n.body ?? "",
    "",
    `Open AkyatPH: ${link}`,
    "",
    `You get these emails because email notifications are on. Turn them off on your account page: ${settings}`,
  ].join("\n");
  const html = `<!doctype html>
<html><body style="margin:0;background:#f8f9fa;font-family:Inter,Arial,sans-serif;color:#1f2937">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px">
        <tr><td style="padding:24px 28px 0;font-weight:800;font-size:18px;color:#1b4332">AkyatPH</td></tr>
        <tr><td style="padding:16px 28px 0;font-size:15px">${escapeHtml(greeting)}</td></tr>
        <tr><td style="padding:8px 28px 0;font-size:20px;font-weight:700;color:#0f172a">${escapeHtml(n.title)}</td></tr>
        ${n.body ? `<tr><td style="padding:8px 28px 0;font-size:15px;line-height:22px">${escapeHtml(n.body)}</td></tr>` : ""}
        <tr><td style="padding:24px 28px">
          <a href="${escapeHtml(link)}" style="display:inline-block;background:#1b4332;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px">Open AkyatPH</a>
        </td></tr>
      </table>
      <p style="max-width:520px;font-size:12px;color:#64748b;line-height:18px">
        You get these emails because email notifications are on in your AkyatPH account.
        <a href="${escapeHtml(settings)}" style="color:#1b4332">Turn them off</a> anytime.
      </p>
    </td></tr>
  </table>
</body></html>`;
  return { text, html };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (!isServiceRole(req)) return new Response(null, { status: 401 });

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("claim_notification_emails", { p_limit: BATCH });
  if (error) {
    console.error(JSON.stringify({ step: "claim", code: error.code ?? "unknown" }));
    return Response.json({ error: "claim failed" }, { status: 500 });
  }
  const batch = (data ?? []) as Email[];
  if (batch.length === 0) return Response.json({ sent: 0 });

  if (!resendKey) {
    await supabase.rpc("finish_notification_emails", {
      p_sent: [],
      p_skipped: batch.map((n) => n.id),
    });
    return Response.json({ error: "not_configured", skipped: batch.length }, { status: 503 });
  }

  const sent: string[] = [];
  const failed: string[] = [];
  for (const n of batch) {
    const { text, html } = render(n);
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [n.email], subject: n.title, text, html }),
      });
      (response.ok ? sent : failed).push(n.id);
    } catch {
      failed.push(n.id);
    }
  }

  const finish = await supabase.rpc("finish_notification_emails", { p_sent: sent, p_failed: failed });
  if (finish.error) {
    console.error(JSON.stringify({ step: "finish", code: finish.error.code ?? "unknown" }));
  }
  const summary = { sent: sent.length, failed: failed.length };
  console.log(JSON.stringify(summary));
  return Response.json(summary, { status: failed.length > 0 ? 500 : 200 });
});
