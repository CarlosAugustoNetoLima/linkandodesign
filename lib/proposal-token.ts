// Link da proposta sem banco de dados: a proposta vai cifrada (AES-256-GCM) no próprio link.
// O link do cliente e o de aprovação usam chaves diferentes, derivadas de PROPOSAL_SECRET.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import type { Locale } from "@/lib/i18n";
import type { PartyKind, PaymentChoice } from "@/lib/proposal-accept";
import type { DocCurrency, DocOptionName, ProposalDoc } from "@/lib/proposal-doc";

export type TokenPurpose = "client" | "approve" | "charge" | "pay";

// O que só o Carlos vê na página de aprovação. Faixa em R$; preços do doc na moeda do cliente.
export type ApprovePayload = {
  doc: ProposalDoc;
  internal: { lower: number; upper: number | null; factor: number | null; cls: string; notes: string[] };
};

// Cobrança da entrada, aberta pelo Carlos depois do contrato assinado (página /proposta/cobranca).
export type ChargePayload = {
  doc: ProposalDoc;
  option: DocOptionName;
  payment: PaymentChoice;
  kind: PartyKind;
  signerName: string;
  signerEmail: string;
};

// Página de pagamento do cliente (/proposta/pagamento). full = pagamento à vista, não entrada.
export type PayPayload = {
  code: string;
  project: string;
  name: string;
  locale: Locale;
  currency: DocCurrency;
  option: DocOptionName;
  payment: PaymentChoice;
  amount: number;
  full: boolean;
  signerEmail: string;
  clientEmail: string;
};

const DAY = 24 * 60 * 60 * 1000;

function key(purpose: TokenPurpose): Buffer | null {
  const secret = process.env.PROPOSAL_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHash("sha256").update(`${purpose}:${secret}`).digest();
}

export function proposalLinksEnabled(): boolean {
  return key("client") !== null;
}

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

export function sealToken(purpose: TokenPurpose, data: unknown, ttlDays: number): string | null {
  const k = key(purpose);
  if (!k) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const plain = deflateRawSync(Buffer.from(JSON.stringify({ exp: Date.now() + ttlDays * DAY, d: data })));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return b64url(Buffer.concat([iv, cipher.getAuthTag(), body]));
}

export function openToken<T>(purpose: TokenPurpose, token: string): T | null {
  const k = key(purpose);
  if (!k || !/^[A-Za-z0-9_-]{40,20000}$/.test(token)) return null;
  try {
    const raw = fromB64url(token);
    const decipher = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    const { exp, d } = JSON.parse(inflateRawSync(plain).toString("utf8")) as { exp: number; d: T };
    return typeof exp === "number" && exp > Date.now() ? d : null;
  } catch {
    return null;
  }
}

// O link do cliente vive a validade da proposta + 60 dias: depois do vencimento a página ainda abre e avisa.
export function clientTokenFor(doc: ProposalDoc): string | null {
  return sealToken("client", doc, doc.validDays + 60);
}

export function siteUrl(req?: Request): string {
  const env = process.env.SITE_URL?.replace(/\/+$/, "");
  if (env) return env;
  if (req) return new URL(req.url).origin;
  return "https://linkandodesign.com";
}
