// Dados do contrato que o cliente preenche ao escolher a opção. Validação compartilhada pela página e pela API.
import type { DocCurrency, DocOptionName } from "@/lib/proposal-doc";

export type PartyKind = "pj" | "pf" | "foreign";
export type PaymentChoice = "pix-plan" | "pix-full" | "card" | "wise";

export type AcceptInput = {
  option: DocOptionName;
  kind: PartyKind;
  legalName: string; // razão social (pj), nome completo (pf), nome ou empresa (foreign)
  taxId: string; // CNPJ (pj), CPF (pf), VAT/EIN opcional (foreign)
  address: string; // rua, número e complemento
  city: string;
  state: string; // UF no Brasil; região/estado no exterior (opcional)
  postalCode: string;
  country: string; // só foreign
  signerName: string; // pj e foreign: quem assina; pf: o próprio
  signerTaxId: string; // pj: CPF de quem assina
  signerEmail: string;
  payment: PaymentChoice;
  agree: boolean;
  noPortfolio: boolean; // cliente pediu sigilo no aceite: vira a cláusula 7.5 do contrato
};

export type AcceptField = Exclude<keyof AcceptInput, "option">;
export type AcceptError = "required" | "cpf" | "cnpj" | "email" | "cep" | "uf" | "payment" | "agree" | "option";

const OPTIONS: DocOptionName[] = ["Essencial", "Recomendado", "Completo"];
const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

export const onlyDigits = (v: string) => v.replace(/\D/g, "");
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function isCpf(value: string): boolean {
  const d = onlyDigits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

// Aceita o CNPJ numérico e o alfanumérico (Receita Federal, a partir de julho de 2026): cada caractere vale código ASCII − 48.
export function isCnpj(value: string): boolean {
  const c = value.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += (c.charCodeAt(i) - 48) * weights[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

export const isEmailAddress = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export function paymentChoices(currency: DocCurrency): PaymentChoice[] {
  return currency === "BRL" ? ["pix-plan", "pix-full", "card"] : ["wise"];
}

export function validateAccept(
  raw: unknown,
  currency: DocCurrency,
): { ok: true; value: AcceptInput } | { ok: false; errors: Partial<Record<AcceptField | "option", AcceptError>> } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kind: PartyKind = r.kind === "pj" || r.kind === "pf" || r.kind === "foreign" ? r.kind : currency === "BRL" ? "pj" : "foreign";
  const v: AcceptInput = {
    option: OPTIONS.includes(r.option as DocOptionName) ? (r.option as DocOptionName) : ("" as DocOptionName),
    kind,
    legalName: str(r.legalName, 160),
    taxId: str(r.taxId, 40),
    address: str(r.address, 200),
    city: str(r.city, 80),
    state: str(r.state, 60),
    postalCode: str(r.postalCode, 20),
    country: kind === "foreign" ? str(r.country, 60) : "Brasil",
    signerName: str(r.signerName, 120),
    signerTaxId: str(r.signerTaxId, 20),
    signerEmail: str(r.signerEmail, 120).toLowerCase(),
    payment: r.payment as PaymentChoice,
    agree: r.agree === true,
    noPortfolio: r.noPortfolio === true,
  };
  if (kind === "pf") v.signerName = v.legalName;
  const errors: Partial<Record<AcceptField | "option", AcceptError>> = {};
  if (!v.option) errors.option = "option";
  for (const f of ["legalName", "address", "city", "postalCode", "signerEmail"] as const) if (!v[f]) errors[f] = "required";
  if (kind === "pj") {
    if (!isCnpj(v.taxId)) errors.taxId = v.taxId ? "cnpj" : "required";
    if (!v.signerName) errors.signerName = "required";
    if (!isCpf(v.signerTaxId)) errors.signerTaxId = v.signerTaxId ? "cpf" : "required";
  }
  if (kind === "pf" && !isCpf(v.taxId)) errors.taxId = v.taxId ? "cpf" : "required";
  if (kind === "foreign") {
    if (!v.country) errors.country = "required";
    if (!v.signerName) errors.signerName = "required";
  } else {
    if (v.postalCode && onlyDigits(v.postalCode).length !== 8) errors.postalCode = "cep";
    if (!UFS.includes(v.state.toUpperCase())) errors.state = v.state ? "uf" : "required";
    else v.state = v.state.toUpperCase();
  }
  if (v.signerEmail && !isEmailAddress(v.signerEmail)) errors.signerEmail = "email";
  if (!paymentChoices(currency).includes(v.payment)) errors.payment = "payment";
  if (!v.agree) errors.agree = "agree";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: v };
}
