import type { Locale } from "@/lib/i18n";
import { isEmail } from "@/lib/mail";
import type { LeadExtras, LeadInput } from "@/lib/lead-proposal";
import { SERVICE_LABEL, fmt } from "@/lib/pricing-base";

export type CrmRow = Record<string, string | number>;

export const CRM_COLUMNS = [
  "Data",
  "Código",
  "Origem",
  "Diagnóstico",
  "Idioma",
  "Nome",
  "E-mail",
  "Telefone",
  "Empresa",
  "Negócio",
  "Serviços",
  "Problema / objetivo",
  "Prazo",
  "Investimento declarado",
  "Decisão",
  "Classe",
  "Faixa interna",
  "Essencial",
  "Recomendado",
  "Completo",
  "Etapa",
  "Próxima ação",
  "Data da próxima ação",
  "Valor fechado",
  "Motivo da perda",
  "Chamada antes",
  "Observações",
  "Conversa",
] as const;

type Col = (typeof CRM_COLUMNS)[number];

const CONVERSATION_MAX = 45_000;

function toRow(values: Partial<Record<Col, string | number>>): CrmRow {
  return Object.fromEntries(CRM_COLUMNS.map((c) => [c, values[c] ?? ""]));
}

// Envia um pedido ao webhook do Apps Script. Nunca lança: sem as variáveis, não faz nada.
async function postCrm(payload: Record<string, unknown>, what: string): Promise<void> {
  const url = process.env.CRM_WEBHOOK_URL;
  const secret = process.env.CRM_WEBHOOK_SECRET;
  if (!url || !secret) return;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret, ...payload }),
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: unknown } | null;
    if (!res.ok || data?.ok !== true) console.error(`[crm] falha ao ${what}:`, res.status, data);
  } catch (err) {
    console.error(`[crm] falha ao ${what}:`, err);
  }
}

export async function recordLead(row: CrmRow): Promise<void> {
  await postCrm({ row }, "registrar lead");
}

// Atualiza a linha do lead pelo código (coluna "Código"). note entra em Observações com a data.
export async function updateLead(code: string, fields: Partial<Record<Col, string | number>>, note?: string): Promise<void> {
  await postCrm({ update: { code, fields, note } }, "atualizar lead");
}

export function chatLeadRow(input: LeadInput, extras: LeadExtras): CrmRow {
  const answers = extras.briefing?.answers ?? {};
  const val = (id: string) => answers[id]?.value ?? "";
  const band = extras.band;
  const bandText = band
    ? band.max
      ? `${fmt({ amount: band.min, currency: "BRL" })}–${fmt({ amount: band.max, currency: "BRL" })}`
      : `a partir de ${fmt({ amount: band.min, currency: "BRL" })}`
    : "";
  const price = (name: string) => extras.proposal?.options.find((o) => o.name === name)?.price ?? "";
  const out = input.status === "out";
  const conversation = input.turns
    .map((t) => `${t.role === "user" ? "Visitante" : "Assistente"}: ${t.content}`)
    .join("\n\n")
    .slice(0, CONVERSATION_MAX);

  return toRow({
    Data: new Date().toISOString(),
    Código: extras.code,
    Origem: "Chat",
    Diagnóstico: input.status === "complete" ? "Completo" : out ? "Fora do perfil" : "Parcial",
    Idioma: input.locale === "en" ? "EN" : "PT",
    Nome: answers.name?.status === "respondido" ? answers.name.value : "",
    "E-mail": isEmail(input.contact) ? input.contact : "",
    Telefone: input.contact && !isEmail(input.contact) ? input.contact : "",
    Empresa: val("company"),
    Negócio: val("business"),
    Serviços: extras.services.map((k) => SERVICE_LABEL[k]).join(", "),
    "Problema / objetivo": val("problem"),
    Prazo: val("deadline"),
    "Investimento declarado": val("budget"),
    Decisão: val("decision"),
    Classe: extras.cls ?? "",
    "Faixa interna": bandText,
    Essencial: price("Essencial"),
    Recomendado: price("Recomendado"),
    Completo: price("Completo"),
    Etapa: out ? "Fora do perfil" : "Novo",
    "Próxima ação": out ? "" : "Responder em até 24h",
    Observações: [val("source") && `Como conheceu: ${val("source")}`, extras.warning].filter(Boolean).join(" · "),
    Conversa: conversation,
  });
}

export function briefingLeadRow(f: {
  locale: Locale;
  name: string;
  email: string;
  phone: string;
  company: string;
  services: string[];
  deadline: string;
  budget: string;
  details: string;
  reference: string;
}): CrmRow {
  return toRow({
    Data: new Date().toISOString(),
    Origem: "Formulário",
    Diagnóstico: "Formulário",
    Idioma: f.locale === "en" ? "EN" : "PT",
    Nome: f.name,
    "E-mail": f.email,
    Telefone: f.phone,
    Empresa: f.company,
    Serviços: f.services.join(", "),
    "Problema / objetivo": f.details + (f.reference ? ` · Referência: ${f.reference}` : ""),
    Prazo: f.deadline,
    "Investimento declarado": f.budget,
    Etapa: "Novo",
    "Próxima ação": "Responder em até 24h",
  });
}
