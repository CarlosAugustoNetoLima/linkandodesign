"use client";

import { createElement, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getDictionary, type Locale } from "@/lib/i18n";
import { EMAIL } from "@/lib/contact";
import { optionsInText } from "@/lib/diagnosis-options";

// Faixas do orçamento: moeda sugerida e os rótulos de cada moeda (o servidor manda em [[faixas:...]]).
export type Budget = { cur: string; sets: Record<string, string[]> };
export type Message = { from: "agent" | "user"; text: string; options?: string; budget?: Budget };

export const BRIEFING_DRAFT_KEY = "linkando:briefing-draft";

const rescue = {
  pt: {
    askContact:
      "Estou com instabilidade agora e não quero que você perca o que já me contou. Me passe seu e-mail aqui: envio esta conversa ao time, que continua o diagnóstico com você por e-mail em até 24h. Se preferir, o /briefing já abre com o que você escreveu.",
    again:
      "Ainda estou com instabilidade. Deixe seu e-mail aqui que eu envio a conversa ao time, ou siga pelo /briefing, que já abre com o que você escreveu.",
    sent: (contact: string) =>
      `Pronto, enviei a conversa ao time. A resposta chega em ${contact} em até 24h. Pode fechar esta página.`,
    contactKnown: (contact: string) =>
      `Estou com instabilidade agora. Para você não perder o que já me contou, enviei a conversa até aqui ao time, que continua o diagnóstico com você em ${contact} em até 24h. Se preferir completar agora, o /briefing já abre com o que você escreveu.`,
  },
  en: {
    askContact:
      "I'm having connection trouble right now and I don't want you to lose what you've told me. Share your email here: I'll send this conversation to the team, who will continue the diagnosis with you by email within 24 hours. If you prefer, /briefing opens with what you've written.",
    again:
      "I'm still having connection trouble. Leave your email here and I'll send the conversation to the team, or continue at /briefing, which opens with what you've written.",
    sent: (contact: string) =>
      `Done, I've sent the conversation to the team. The reply will reach ${contact} within 24 hours. You can close this page.`,
    contactKnown: (contact: string) =>
      `I'm having connection trouble right now. So you don't lose what you've told me, I've sent the conversation so far to the team, who will continue the diagnosis with you at ${contact} within 24 hours. If you'd rather finish now, /briefing opens with what you've written.`,
  },
} as const;

export const privacy = {
  pt: {
    short: "Atendimento por IA. Se você informar e-mail ou telefone aqui, enviamos esta conversa ao nosso time.",
    toggle: "Privacidade",
    items: [
      "Quem responde: um assistente de IA (Google Gemini). Suas mensagens, inclusive nome e e-mail que você digitar aqui, são processadas pelo Google. No plano gratuito, o Google pode usar o conteúdo para melhorar os produtos dele. Por isso, não envie dados sensíveis aqui.",
      "O que guardamos: só se você informar e-mail ou telefone, a conversa vai por e-mail ao time da Linkando Design e fica registrada na planilha de atendimento do estúdio (Google), para preparar a proposta e acompanhar o contato. Guardamos por até 2 anos.",
      `Responsável: Linkando Design, ${EMAIL}. Para acessar, corrigir ou apagar seus dados (LGPD, art. 18), escreva para esse e-mail.`,
    ],
  },
  en: {
    short: "AI-assisted chat. If you share an email or phone here, we send this conversation to our team.",
    toggle: "Privacy",
    items: [
      "Who replies: an AI assistant (Google Gemini). Your messages, including any name and email you type here, are processed by Google. On the free plan, Google may use content to improve its products, so please don't share sensitive data here.",
      "What we keep: only if you share an email or phone, the conversation is emailed to the Linkando Design team and recorded in the studio's client spreadsheet (Google), to prepare the proposal and follow up. We keep it for up to 2 years.",
      `Controller: Linkando Design, ${EMAIL}. To access, correct or delete your data, write to that address.`,
    ],
  },
} as const;

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE_RE = /\+?\d[\d\s().-]{7,}\d/;

function findPhone(text: string): string | null {
  const m = text.match(PHONE_RE)?.[0].trim();
  if (!m) return null;
  const digits = m.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 13 && !/^\d{4}-\d{2}-\d{2}$/.test(m) ? m : null;
}

const DONE_RE = /\[\[\s*diagnostico-completo\s*\]\]/i;
const OUT_RE = /\[\[\s*diagnostico-fora\s*\]\]/i;

export function stripMarkers(text: string): string {
  return text.replace(/\[\[[^\]]*\]\]/g, "").replace(/\[\[[^\]]*\]?$/, "").trimEnd();
}

const BUDGET_RE = /\[\[\s*faixas:([^\]]+)\]\]/i;

// Lê o marcador de faixas. Inválido (JSON quebrado, sem a moeda sugerida) vira null e não mostra botões.
export function budgetIn(text: string): Budget | null {
  const raw = text.match(BUDGET_RE)?.[1];
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as { cur?: unknown; sets?: unknown };
    if (typeof v.cur !== "string" || !v.sets || typeof v.sets !== "object") return null;
    const sets: Record<string, string[]> = {};
    for (const [cur, list] of Object.entries(v.sets as Record<string, unknown>)) {
      if (Array.isArray(list) && list.length && list.every((x) => typeof x === "string")) sets[cur] = list as string[];
    }
    return sets[v.cur] ? { cur: v.cur, sets } : null;
  } catch {
    return null;
  }
}

type LeadStatus = "partial" | "complete" | "out";
type LeadState = "none" | LeadStatus;

// Moeda do lead: a escolhida na tela; sem escolha, a das últimas faixas mostradas.
function leadBody(locale: Locale, contact: string, status: LeadStatus, msgs: Message[], pickedCur?: string): string {
  const shown = [...msgs].reverse().find((m) => m.budget)?.budget?.cur;
  return JSON.stringify({
    locale,
    contact,
    status,
    website: "",
    currency: pickedCur ?? shown,
    messages: msgs.map((m) => ({ role: m.from === "user" ? "user" : "assistant", content: m.text })),
  });
}

const LINKABLE = /(\/(?:briefing|apresentacoes(?:\/[a-z0-9-]+)?|portfolio|sobre|projeto\/[a-z0-9-]+)\b|https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
export function renderText(text: string) {
  return text.split(LINKABLE).map((part, i) => {
    if (i % 2 === 0) return part;
    const cls = "font-semibold text-lime underline decoration-lime/50 underline-offset-2 hover:decoration-lime";
    if (part.startsWith("/"))
      return createElement(Link, { key: i, href: part, className: cls }, part);
    if (part.includes("@") && !part.startsWith("http"))
      return createElement("a", { key: i, href: `mailto:${part}`, className: cls }, part);
    return createElement(
      "a",
      { key: i, href: part, target: "_blank", rel: "noopener noreferrer", className: cls },
      part,
    );
  });
}

export function saveBriefingDraft(locale: Locale, msgs: Message[], contact: string | null) {
  try {
    const header = locale === "pt" ? "Do chat de diagnóstico:" : "From the diagnosis chat:";
    const lines = msgs.filter((m) => m.from === "user").map((m) => `- ${m.text}`);
    const details = [header, ...lines].join("\n").slice(0, 4000);
    const email = contact && EMAIL_RE.test(contact) ? contact : "";
    sessionStorage.setItem(BRIEFING_DRAFT_KEY, JSON.stringify({ details, email }));
  } catch {
    // sessionStorage indisponível (modo privado, bloqueio): o rascunho é só um atalho
  }
}

export function useDiagnosisChat(locale: Locale) {
  const t = getDictionary(locale).chat;
  const [messages, setMessages] = useState<Message[]>([{ from: "agent", text: t.greeting }]);
  const [typing, setTyping] = useState(false);
  const busyRef = useRef(false);
  const contactRef = useRef<string | null>(null);
  const leadStateRef = useRef<LeadState>("none");
  const messagesRef = useRef<Message[]>([]);
  const rescueRef = useRef(false);
  // Moeda escolhida pelo visitante nas faixas (EN: € ou US$). Ref, para o pagehide e o envio lerem o valor atual.
  const budgetCurRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    function onPageHide() {
      const contact = contactRef.current;
      if (!contact || leadStateRef.current !== "none") return;
      leadStateRef.current = "partial";
      navigator.sendBeacon(
        "/api/chat/lead",
        new Blob([leadBody(locale, contact, "partial", messagesRef.current, budgetCurRef.current)], { type: "application/json" }),
      );
    }
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [locale]);

  function setBudgetCurrency(cur: string) {
    budgetCurRef.current = cur;
  }

  function postLead(status: LeadStatus, msgs: Message[]) {
    const contact = contactRef.current ?? "";
    if (!contact && status !== "out") return;
    const prev = leadStateRef.current;
    leadStateRef.current = status;
    fetch("/api/chat/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: leadBody(locale, contact, status, msgs, budgetCurRef.current),
    }).catch(() => {
      leadStateRef.current = prev;
    });
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busyRef.current) return;
    busyRef.current = true;

    const nextMessages: Message[] = [...messages, { from: "user", text: trimmed }];
    const email = trimmed.match(EMAIL_RE)?.[0];
    const newContact = email ?? findPhone(trimmed);
    if (email) contactRef.current = email;
    else if (!contactRef.current) contactRef.current = findPhone(trimmed);

    if (rescueRef.current && newContact && contactRef.current) {
      const done: Message[] = [...nextMessages, { from: "agent", text: rescue[locale].sent(contactRef.current) }];
      setMessages(done);
      postLead("partial", done);
      rescueRef.current = false;
      busyRef.current = false;
      return;
    }

    let reply = "";
    setMessages(nextMessages);
    setTyping(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locale,
          website: "",
          budgetCurrency: budgetCurRef.current,
          messages: nextMessages.map((m) => ({
            role: m.from === "user" ? "user" : "assistant",
            content: m.text,
          })),
        }),
      });

      if (!res.ok || !res.body) throw new Error(`status ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      let started = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        reply = acc;
        if (!started) {
          started = true;
          rescueRef.current = false;
          setTyping(false);
          setMessages((m) => [...m, { from: "agent", text: "" }]);
        }
        const current = stripMarkers(acc);
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { from: "agent", text: current };
          return copy;
        });
      }

      if (!started) throw new Error("resposta vazia");
      // Respostas prontas: o id vem da IA, os rótulos vêm do catálogo (DiagnosisChat) ou das faixas do servidor.
      const options = optionsInText(acc);
      const budget = options === "budget" ? budgetIn(acc) : null;
      if (options && (options !== "budget" || budget)) {
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { ...copy[copy.length - 1], options, ...(budget ? { budget } : {}) };
          return copy;
        });
      }
    } catch {
      saveBriefingDraft(locale, nextMessages, contactRef.current);
      setTyping(false);
      const contact = contactRef.current;
      if (contact && leadStateRef.current !== "complete") {
        const text = rescue[locale].contactKnown(contact);
        setMessages((m) => [...m, { from: "agent", text }]);
        postLead("partial", [...nextMessages, { from: "agent", text }]);
      } else if (rescueRef.current) {
        setMessages((m) => [...m, { from: "agent", text: rescue[locale].again }]);
      } else {
        rescueRef.current = true;
        setMessages((m) => [...m, { from: "agent", text: rescue[locale].askContact }]);
      }
    } finally {
      busyRef.current = false;
      setTyping(false);
      if (DONE_RE.test(reply) && leadStateRef.current !== "complete") {
        postLead("complete", [...nextMessages, { from: "agent", text: stripMarkers(reply) }]);
      } else if (OUT_RE.test(reply) && leadStateRef.current === "none") {
        postLead("out", [...nextMessages, { from: "agent", text: stripMarkers(reply) }]);
      }
    }
  }

  return { messages, typing, send, setBudgetCurrency };
}
