import { updateLead } from "@/lib/crm";
import { isEmail, makeLimiter, sendSiteMail, smtpConfigured } from "@/lib/mail";
import { money } from "@/lib/proposal-doc";
import { dryRunSave, paidNoticeStudioEmail } from "@/lib/proposal-mail";
import { openToken, type PayPayload } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";

const tooMany = makeLimiter(5, 60 * 60 * 1000);

// O cliente clicou "Já paguei" na transferência Wise. Só avisa o estúdio: a etapa Ganho só muda depois da conferência.
// Pix e cartão pelo Mercado Pago confirmam sozinhos (webhook), então não passam por aqui.
export async function POST(req: Request) {
  if (!allowedOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
  if (oversized(req, 40_000)) return Response.json({ error: "large" }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const b = (body && typeof body === "object" ? body : {}) as { token?: unknown; website?: unknown };
  if (typeof b.website === "string" && b.website.trim()) return Response.json({ ok: true });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooMany(ip)) return Response.json({ error: "rate" }, { status: 429 });

  const p = typeof b.token === "string" ? openToken<PayPayload>("pay", b.token) : null;
  if (!p) return Response.json({ error: "invalid" }, { status: 400 });
  if (p.payment !== "wise") return Response.json({ error: "method" }, { status: 422 });

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (!dryRun && !smtpConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });

  const mail = paidNoticeStudioEmail(p);
  if (dryRun) {
    await dryRunSave("pago-estudio", "estúdio", mail);
    return Response.json({ ok: true, dryRun: true });
  }
  try {
    await sendSiteMail({ ...mail, replyTo: isEmail(p.clientEmail) ? { address: p.clientEmail } : undefined });
  } catch (err) {
    console.error("[proposta/pago] falha ao enviar:", err);
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  await updateLead(p.code, { "Próxima ação": `Conferir o pagamento de ${money(p.amount, p.currency)} na Wise` });
  return Response.json({ ok: true });
}
