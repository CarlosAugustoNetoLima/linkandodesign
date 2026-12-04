// Dados de transferência para o cliente no exterior (Wise), do env: WISE_EUR e WISE_USD, linhas separadas por "|" no formato "Rótulo: valor". Server only.
import type { DocCurrency } from "@/lib/proposal-doc";

export type WiseLine = { label: string; value: string };

export function wiseLines(currency: DocCurrency): WiseLine[] | null {
  const raw = currency === "EUR" ? process.env.WISE_EUR : currency === "USD" ? process.env.WISE_USD : "";
  if (!raw?.trim()) return null;
  const lines = raw
    .split("|")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(":");
      return i < 0 ? { label: "", value: l } : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
    });
  return lines.length ? lines : null;
}
