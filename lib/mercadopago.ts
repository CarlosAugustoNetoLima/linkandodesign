// Mercado Pago (Pix e cartão da entrada): chamadas à API com fetch, sem o SDK node, e validação do webhook. Server only.
// As credenciais vêm só do env e nunca são logadas. Sem dependência de alias: o teste de assinatura roda direto.
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.mercadopago.com";
const TIMEOUT_MS = 15_000;

export type MpConfig = { accessToken: string; publicKey: string; webhookSecret: string | null };

// Configuração para cobrar: precisa do token e da public key. Sem elas, a página avisa que o pagamento chega por e-mail.
export function mpConfig(): MpConfig | null {
  const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
  const publicKey = process.env.NEXT_PUBLIC_MP_PUBLIC_KEY?.trim();
  if (!accessToken || !publicKey) return null;
  return { accessToken, publicKey, webhookSecret: process.env.MP_WEBHOOK_SECRET?.trim() || null };
}

// Parcelas oferecidas no cartão (com juros por conta do cliente acima de CARD_NO_INTEREST). Padrão 6.
export function cardMaxInstallments(): number {
  const n = Number(process.env.CARD_WITH_INTEREST);
  return Number.isInteger(n) && n >= 1 ? n : 6;
}

export type MpPayment = {
  id: number;
  status: string;
  status_detail: string;
  transaction_amount: number;
  installments?: number | null;
  payment_type_id?: string | null;
  payment_method_id?: string | null;
  external_reference?: string | null;
  metadata?: Record<string, unknown> | null;
};

// Falha da API do MP (ou falta de configuração). status é o HTTP; message vem do MP e não traz dados de cartão.
export class MpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "MpError";
    this.status = status;
  }
}

async function request<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown; idempotencyKey?: string },
): Promise<T> {
  const cfg = mpConfig();
  if (!cfg) throw new MpError(503, "not_configured");
  const headers: Record<string, string> = { Authorization: `Bearer ${cfg.accessToken}` };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.idempotencyKey) headers["X-Idempotency-Key"] = init.idempotencyKey;
  const res = await fetch(`${API}${path}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => null)) as (T & { message?: unknown }) | null;
  if (!res.ok || !data) {
    const message = typeof data?.message === "string" ? data.message : `HTTP ${res.status}`;
    throw new MpError(res.ok ? 502 : res.status, message);
  }
  return data;
}

export function mpCreatePayment(body: Record<string, unknown>, idempotencyKey: string): Promise<MpPayment> {
  return request<MpPayment>("/v1/payments", { method: "POST", body, idempotencyKey });
}

export function mpGetPayment(id: string): Promise<MpPayment> {
  return request<MpPayment>(`/v1/payments/${encodeURIComponent(id)}`, { method: "GET" });
}

// Assinatura do webhook: x-signature = "ts=...,v1=...". O manifest é "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
// (data.id em minúsculas; a parte ausente sai do manifest). HMAC-SHA256 em hex com MP_WEBHOOK_SECRET, comparado em tempo constante.
export function verifyMpSignature(headers: Headers, dataId: string | null | undefined): boolean {
  const secret = process.env.MP_WEBHOOK_SECRET?.trim();
  if (!secret) return false;
  let ts = "";
  let v1 = "";
  for (const part of (headers.get("x-signature") ?? "").split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === "ts") ts = value;
    if (key === "v1") v1 = value;
  }
  if (!ts || !v1) return false;
  const parts: string[] = [];
  const id = dataId?.toLowerCase();
  if (id) parts.push(`id:${id}`);
  const requestId = headers.get("x-request-id");
  if (requestId) parts.push(`request-id:${requestId}`);
  parts.push(`ts:${ts}`);
  const expected = createHmac("sha256", secret).update(`${parts.join(";")};`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
