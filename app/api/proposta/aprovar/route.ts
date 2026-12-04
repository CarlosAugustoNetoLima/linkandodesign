import { updateLead } from "@/lib/crm";
import { isEmail, makeLimiter, sendClientMail, smtpConfigured } from "@/lib/mail";
import { money, optionLabel, type ProposalDoc } from "@/lib/proposal-doc";
import { clientProposalEmail, dryRunSave } from "@/lib/proposal-mail";
import { clientTokenFor, openToken, siteUrl, type ApprovePayload } from "@/lib/proposal-token";
import { allowedOrigin, oversized } from "@/lib/request-guard";

export const runtime = "nodejs";

const tooMany = makeLimiter(20, 60 * 60 * 1000);

// O Carlos aprova a prévia na página de aprovação: confirma os três valores e a proposta vai ao cliente.
export async function POST(req: Request) {
  if (!allowedOrigin(req)) return Response.json({ error: "origin" }, { status: 403 });
  if (oversized(req, 40_000)) return Response.json({ error: "large" }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const b = (body && typeof body === "object" ? body : {}) as { token?: unknown; prices?: unknown };

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (tooMany(ip)) return Response.json({ error: "rate" }, { status: 429 });

  const payload = typeof b.token === "string" ? openToken<ApprovePayload>("approve", b.token) : null;
  if (!payload) return Response.json({ error: "invalid" }, { status: 400 });

  const raw = Array.isArray(b.prices) ? b.prices : [];
  const prices = raw.map((p) => (typeof p === "number" || typeof p === "string" ? Math.round(Number(p)) : NaN));
  if (prices.length !== 3 || prices.some((p) => !Number.isInteger(p) || p < 1 || p > 10_000_000)) {
    return Response.json({ error: "prices" }, { status: 422 });
  }

  const dryRun = process.env.LEAD_DRY_RUN === "1";
  if (!dryRun && !smtpConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });
  if (!isEmail(payload.doc.email)) return Response.json({ error: "email" }, { status: 422 });

  const doc: ProposalDoc = {
    ...payload.doc,
    options: payload.doc.options.map((o, i) => ({ ...o, price: prices[i] })),
    issued: new Date().toISOString(),
  };
  const token = clientTokenFor(doc);
  if (!token) return Response.json({ error: "not_configured" }, { status: 503 });
  const url = `${siteUrl(req)}/proposta/${token}`;
  const mail = clientProposalEmail(doc, url);

  if (dryRun) {
    await dryRunSave("aprovar-cliente", doc.email, mail);
    return Response.json({ ok: true, url, dryRun: true });
  }
  try {
    await sendClientMail({ to: doc.email, ...mail });
  } catch (err) {
    console.error("[proposta/aprovar] falha ao enviar:", err);
    return Response.json({ error: "send_failed" }, { status: 502 });
  }
  const sent = doc.options.map((o) => `${optionLabel(o.name, "pt", false)} ${money(o.price, doc.currency)}`).join(" · ");
  await updateLead(
    doc.code,
    { Etapa: "Proposta enviada", "Próxima ação": "Aguardar a escolha do cliente" },
    `Proposta enviada: ${sent}`,
  );
  return Response.json({ ok: true, url });
}
