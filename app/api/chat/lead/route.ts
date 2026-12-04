import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clean, isEmail, makeLimiter, sendSiteMail, smtpConfigured } from "@/lib/mail";
import { chatLeadRow, recordLead } from "@/lib/crm";
import { buildLeadEmail, prepareLeadExtras, type LeadInput } from "@/lib/lead-proposal";
import { currencyFactor, qualify } from "@/lib/pricing-base";
import { sealToken, siteUrl, type ApprovePayload } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";
export const maxDuration = 60;


type Turn = { role: "user" | "assistant"; content: string };

const tooMany = makeLimiter(5, 60 * 60 * 1000);

export async function POST(req: Request) {
  if (!allowedOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
  if (oversized(req, 200_000)) return Response.json({ error: "large" }, { status: 413 });
  let body: { contact?: string; locale?: string; status?: string; messages?: Turn[]; website?: string; currency?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  if (typeof body.website === "string" && body.website.trim()) return Response.json({ ok: true });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooMany(ip)) return Response.json({ error: "rate" }, { status: 429 });

  const contact = clean(body.contact, 120);
  const turns: Turn[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter(
      (m): m is Turn =>
        !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
    )
    .slice(-80)
    // Marcadores internos (diagnostico-*, opcoes:*) não vão ao e-mail nem à planilha.
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000).replace(/\[\[[^\]]*\]\]/g, "").trim() }));

  const locale = body.locale === "en" ? "en" : "pt";
  const status: LeadInput["status"] = body.status === "complete" ? "complete" : body.status === "out" ? "out" : "partial";
  const saidByVisitor = Boolean(contact) && turns.some((m) => m.role === "user" && m.content.includes(contact));
  if (contact && !saidByVisitor) return Response.json({ error: "invalid" }, { status: 400 });
  if (status === "out") {
    const fit = qualify(turns.filter((m) => m.role === "user").map((m) => m.content), locale).fit;
    if (fit !== "abaixo") return Response.json({ error: "invalid" }, { status: 400 });
  } else if (!contact) return Response.json({ error: "invalid" }, { status: 400 });

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (!dryRun && !smtpConfigured()) {
    console.error("[chat/lead] SMTP não configurado");
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  // Moeda que o visitante escolheu nas faixas: a proposta sai nela quando ele não informou um valor.
  const currencyHint = body.currency === "BRL" || body.currency === "EUR" || body.currency === "USD" ? body.currency : undefined;
  const input: LeadInput = { contact, locale, status, turns, currencyHint };
  const extras = await prepareLeadExtras(input);
  const p = extras.proposal;
  const approve = p?.doc.email
    ? sealToken(
        "approve",
        {
          doc: p.doc,
          internal: { lower: p.lower, upper: p.upper, factor: p.currency === "BRL" ? null : currencyFactor(p.currency), cls: extras.cls ?? "", notes: p.notes },
        } satisfies ApprovePayload,
        30,
      )
    : null;
  const mail = buildLeadEmail(input, extras, { approve: approve ? `${siteUrl(req)}/proposta/aprovar/${approve}` : undefined });

  if (dryRun) {
    const dir = process.env.LEAD_DRY_RUN_DIR || join(tmpdir(), "linkando-lead");
    const base = join(dir, `${Date.now()}-${input.status}`);
    await mkdir(dir, { recursive: true });
    await writeFile(`${base}.txt`, `Assunto: [Site] ${mail.subject}\n\n${mail.text}`);
    await writeFile(`${base}.html`, mail.html);
    console.log(`[chat/lead] LEAD_DRY_RUN: e-mail gravado em ${base}.txt (nada foi enviado)`);
    return Response.json({ ok: true, dryRun: true });
  }

  const [sent] = await Promise.allSettled([
    sendSiteMail({
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      replyTo: isEmail(contact) ? { address: contact } : undefined,
    }),
    recordLead(chatLeadRow(input, extras)),
  ]);
  if (sent.status === "rejected") {
    console.error("[chat/lead] falha ao enviar:", sent.reason);
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  return Response.json({ ok: true });
}
