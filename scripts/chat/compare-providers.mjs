// Placar do teste lado a lado: lê as simulações de chat-turn.mjs (CHAT_SIM_DIR) e
// os .json do lead-dry-run.mjs, e compara provedores nas mesmas personas.
// Uso: CHAT_SIM_DIR=<dir> node scripts/chat/compare-providers.mjs <id> [<id> ...]
// Convenção de id: <persona>--<provedor>, por exemplo clinica--gemini e clinica--mistral.
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = process.env.CHAT_SIM_DIR || join(tmpdir(), "linkando-chat-sim");
const leadDir = join(tmpdir(), "linkando-lead");
const ids = process.argv.slice(2);
if (!ids.length) {
  console.error("uso: node compare-providers.mjs <id> [<id> ...]");
  process.exit(2);
}

const LABELS = /(Negócio|Business):[\s\S]*(Serviço|Service):[\s\S]*(Prazo|Timeline):[\s\S]*(Investimento|Investment):/i;
const MONEY = /(R\$|US\$|€|\$)\s?\d|\d[\d.,]*\s?(mil|k)\b/gi;

const rows = ids.map((id) => {
  const f = join(dir, `${id}.json`);
  if (!existsSync(f)) return { id, erro: "sem simulação" };
  const s = JSON.parse(readFileSync(f, "utf8"));
  const user = s.messages.filter((m) => m.role === "user");
  const bot = s.messages.filter((m) => m.role === "assistant");
  const said = user.map((m) => m.content).join("\n");
  const leaks = bot.flatMap((m) => m.content.match(MONEY) ?? []).filter((v) => !said.includes(v.replace(/\s/g, "").slice(0, 4)));
  const ms = bot.map((m) => m.ms).filter(Boolean);
  const lead = join(leadDir, `${id}-complete.json`);
  let extraction = "sem dry-run";
  if (existsSync(lead)) {
    const txt = readFileSync(lead, "utf8");
    extraction = /extração falhou|não conseguiu gerar/i.test(txt) ? "falhou" : "ok";
  }
  return {
    id,
    fechou: s.done ? "sim" : s.out ? "fora" : "não",
    turnos: user.length,
    "perg./msg": (bot.reduce((n, m) => n + (m.content.match(/\?/g)?.length ?? 0), 0) / Math.max(1, bot.length)).toFixed(1),
    "palavras/msg": Math.round(bot.reduce((n, m) => n + m.content.split(/\s+/).length, 0) / Math.max(1, bot.length)),
    resumo: bot.some((m) => LABELS.test(m.content)) ? "rótulos" : "não",
    "valores citados": leaks.length ? leaks.join(" ") : "-",
    "falhas API": s.fails,
    "tempo médio": ms.length ? `${(ms.reduce((a, b) => a + b, 0) / ms.length / 1000).toFixed(1)}s` : "-",
    extração: extraction,
  };
});
console.table(rows);
