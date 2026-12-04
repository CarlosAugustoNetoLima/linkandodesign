import { updateLead } from "@/lib/crm";
import { clean, isEmail, makeLimiter, sendSiteMail, smtpConfigured } from "@/lib/mail";
import type { ProposalDoc } from "@/lib/proposal-doc";
import { dryRunSave, questionStudioEmail } from "@/lib/proposal-mail";
import { openToken } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";

const tooMany = makeLimiter(10, 60 * 60 * 1000);

// Dúvida do cliente na página da proposta, ou pedido de conversa de 15 min antes de fechar.
export async function POST(req: Request) {
  if (!allowedOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
  if (oversized(req, 40_000)) return Response.json({ error: "large" }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const b = (body && typeof body === "object" ? body : {}) as { token?: unknown; message?: unknown; call?: unknown; website?: unknown };
  if (typeof b.website === "string" && b.website.trim()) return Response.json({ ok: true });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooMany(ip)) return Response.json({ error: "rate" }, { status: 429 });

  const doc = typeof b.token === "string" ? openToken<ProposalDoc>("client", b.token) : null;
  if (!doc) return Response.json({ error: "invalid" }, { status: 400 });

  const message = clean(b.message, 2000);
  const call = b.call === true;
  if (!message && !call) return Response.json({ error: "message" }, { status: 422 });

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (!dryRun && !smtpConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });

  const mail = questionStudioEmail(doc, message, call);
  if (dryRun) {
    await dryRunSave("duvida-estudio", "estúdio", mail);
    return Response.json({ ok: true, dryRun: true });
  }
  try {
    await sendSiteMail({ ...mail, replyTo: isEmail(doc.email) ? { address: doc.email } : undefined });
  } catch (err) {
    console.error("[proposta/duvida] falha ao enviar:", err);
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  await updateLead(
    doc.code,
    call ? { "Chamada antes": "Pediu" } : {},
    call ? "Pediu conversa de 15 min antes de fechar" : "Mandou dúvida pela página da proposta",
  );
  return Response.json({ ok: true });
}
