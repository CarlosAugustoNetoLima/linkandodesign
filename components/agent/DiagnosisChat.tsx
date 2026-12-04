"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Check } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import { lastHeroHeight, takeDiagOrigin } from "@/lib/diag-transition";
import { optionsFor } from "@/lib/diagnosis-options";
import LivingDots from "@/components/agent/LivingDots";
import { privacy, renderText, useDiagnosisChat } from "@/components/agent/useDiagnosisChat";

// Layout no cliente (antes da pintura); no servidor, useEffect para não avisar.
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const copy = {
  pt: { title: "Vamos entender o seu projeto.", lead: "Diagnóstico gratuito. A proposta chega por e-mail em até 24h.", name: "Linkando" },
  en: { title: "Let's understand your project.", lead: "Free diagnosis. The proposal arrives by email within 24 hours.", name: "Linkando" },
} as const;

const optionsCopy = {
  pt: { single: "Escolha uma opção", multi: "Escolha uma ou mais", hint: "ou escreva abaixo", send: "Enviar", currency: "Moeda" },
  en: { single: "Choose one", multi: "Choose one or more", hint: "or type below", send: "Send", currency: "Currency" },
} as const;

const CURRENCY_SYMBOL: Record<string, string> = { EUR: "€", USD: "US$" };

export default function DiagnosisChat({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).chat;
  const c = copy[locale];
  const { messages, typing, send, setBudgetCurrency } = useDiagnosisChat(locale);
  const [input, setInput] = useState("");
  // Moeda escolhida no seletor das faixas (vazia = a sugerida pelo servidor).
  const [curPick, setCurPick] = useState<string | null>(null);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const origin = useRef<ReturnType<typeof takeDiagOrigin>>(null);
  const originTaken = useRef(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const empty = messages.length <= 1 && !typing;
  const emptyRef = useRef(empty);
  emptyRef.current = empty;
  const router = useRouter();
  const started = useRef(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const chooseTimer = useRef<number | undefined>(undefined);
  const groupId = useId();
  const reduceMotion = useReducedMotion();
  const lastMsg = messages[messages.length - 1];
  // Faixas do orçamento: vêm da mensagem (moeda escolhida ou sugerida); o catálogo não tem o id "budget".
  const budget = !empty && !typing && lastMsg?.from === "agent" && lastMsg.options === "budget" ? lastMsg.budget ?? null : null;
  const budgetCur = budget && curPick && budget.sets[curPick] ? curPick : budget?.cur ?? null;
  const budgetItems = budget && budgetCur ? budget.sets[budgetCur] ?? null : null;
  const lastOptions = budgetItems
    ? { multi: false, items: budgetItems }
    : !empty && !typing && lastMsg?.from === "agent" && lastMsg.options
      ? optionsFor(lastMsg.options, locale)
      : null;

  useEffect(() => {
    setPicked([]);
    setChosen(null);
  }, [messages.length]);

  useEffect(() => () => window.clearTimeout(chooseTimer.current), []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let text = "";
    try {
      text = sessionStorage.getItem("linkando:diag-start") ?? "";
      sessionStorage.removeItem("linkando:diag-start");
    } catch {}
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) {
      if (!text) text = q;
      router.replace("/diagnostico");
    }
    text = text.trim().slice(0, 2000);
    if (text) send(text);
  }, []);

  function scrollToEnd(behavior: ScrollBehavior) {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      nearBottom.current = el.scrollHeight - (el.scrollTop + el.clientHeight) < 160;
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const scroller = scrollRef.current;
    const composer = composerRef.current;
    if (!scroller || !composer || typeof ResizeObserver === "undefined") return;
    // O composer cresce com o texto e encolhe a área de mensagens: quem estava no fim continua no fim.
    const ro = new ResizeObserver(() => {
      if (nearBottom.current && !emptyRef.current) scrollToEnd("auto");
    });
    ro.observe(scroller);
    ro.observe(composer);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (messages.length <= 1 && !typing) return;
    const last = messages[messages.length - 1];
    if (last?.from === "user") nearBottom.current = true;
    if (!nearBottom.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollToEnd(reduce ? "auto" : "smooth");
  }, [messages, typing]);

  useIsoLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // O efeito roda duas vezes em dev (Strict Mode): a origem é lida uma só vez.
    if (!originTaken.current) {
      originTaken.current = true;
      origin.current = takeDiagOrigin();
    }
    const from = origin.current;
    const r = box.getBoundingClientRect();
    let top = 0;
    let left = 0;
    let right = 0;
    let bottom = r.height * 0.35;
    if (from) {
      top = Math.max(0, from.top - r.top);
      left = Math.max(0, from.left - r.left);
      right = Math.max(0, r.right - (from.left + from.width));
      bottom = Math.max(0, r.bottom - (from.top + from.height));
    }
    const anim = box.animate(
      [
        { clipPath: `inset(${top}px ${right}px ${bottom}px ${left}px round 24px)` },
        { clipPath: "inset(0px 0px 0px 0px round 24px)" },
      ],
      { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "none" },
    );
    return () => anim.cancel();
  }, []);

  // Caminho de volta: ao clicar num link para a home, o box encolhe até o tamanho do hero e só então navega.
  useEffect(() => {
    let leaving = false;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href="/"]') as HTMLAnchorElement | null;
      const box = boxRef.current;
      if (!a || !box || leaving) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      e.preventDefault();
      e.stopPropagation();
      leaving = true;
      router.prefetch("/");
      const h = box.getBoundingClientRect().height;
      const target = lastHeroHeight();
      const bottom = Math.max(0, h - (target && target < h ? target : h * 0.65));
      const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
      box.querySelectorAll<HTMLElement>(".diag-content-in").forEach((el) =>
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease-out", fill: "forwards" }),
      );
      const anim = box.animate(
        [
          { clipPath: "inset(0px 0px 0px 0px round 24px)" },
          { clipPath: `inset(0px 0px ${bottom}px 0px round 24px)` },
        ],
        { duration: 700, easing: ease, fill: "forwards" },
      );
      // Reenvia o clique original para o Link (navegação e fechamento do menu mobile seguem como antes).
      anim.onfinish = () => a.click();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input]);

  function submit(text: string) {
    if (!text.trim() || typing) return;
    setInput("");
    send(text);
  }

  function toggle(label: string) {
    setPicked((p) => (p.includes(label) ? p.filter((x) => x !== label) : [...p, label]));
  }

  // Na ordem do catálogo, não na ordem dos cliques.
  function sendPicked() {
    if (!lastOptions) return;
    submit(lastOptions.items.filter((label) => picked.includes(label)).join(", "));
  }

  // Única: mostra a escolha e só envia depois de um instante, para o ✓ aparecer antes da mensagem.
  function chooseOne(label: string) {
    if (chosen || typing) return;
    setChosen(label);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chooseTimer.current = window.setTimeout(() => submit(label), reduce ? 0 : 220);
  }

  // Teclado: a letra da opção equivale ao clique; na múltipla, Enter envia a seleção.
  function onOptionKey(e: KeyboardEvent) {
    if (!lastOptions || chosen || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
    if (e.key === "Enter" && lastOptions.multi && picked.length > 0) {
      e.preventDefault();
      sendPicked();
      return;
    }
    if (!/^[a-z]$/i.test(e.key)) return;
    const label = lastOptions.items[e.key.toLowerCase().charCodeAt(0) - 97];
    if (!label) return;
    if (lastOptions.multi) toggle(label);
    else chooseOne(label);
  }

  const onKeyRef = useRef(onOptionKey);
  onKeyRef.current = onOptionKey;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const canSend = input.trim().length > 0 && !typing;

  return (
    <section className="px-4 pb-4 sm:px-6 sm:pb-6">
      <div
        ref={boxRef}
        className="relative flex h-[calc(100dvh-4rem-1rem)] flex-col overflow-hidden rounded-[24px] bg-charcoal text-white sm:h-[calc(100dvh-4rem-1.5rem)] md:h-[calc(100dvh-5rem-1.5rem)]"
      >
        <LivingDots contained active={typing} className="rounded-[24px]" />
        <div
          ref={scrollRef}
          role="log"
          aria-live="polite"
          aria-label={t.dialogAria}
          className="diag-content-in relative z-10 flex flex-1 flex-col overflow-y-auto"
        >
          <div
            className={`mx-auto my-auto flex w-full max-w-[760px] flex-col px-5 pt-8 ${empty ? "pb-6" : "gap-6 pb-8 md:pt-12"}`}
          >
            {empty && (
              <div className="mb-8 text-center">
                <h1 className="font-display text-h1 font-extrabold text-white">{c.title}</h1>
                <p className="mt-4 text-base text-white/60">{c.lead}</p>
              </div>
            )}

            {messages.map((m, i) =>
              m.from === "user" ? (
                <div
                  key={i}
                  className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-[18px] rounded-br-[6px] bg-[#F4F3EE] px-4 py-3 text-[15px] shadow-[0_8px_24px_-12px_rgba(0,0,0,.6)] leading-relaxed text-ink"
                >
                  {m.text}
                </div>
              ) : (
                <div key={i} className={`rounded-[18px] rounded-bl-[6px] border border-white/[0.08] bg-[#2F2F34] px-5 py-4 shadow-[0_8px_24px_-12px_rgba(0,0,0,.6)] ${empty ? "mx-auto max-w-[620px] text-center" : "mr-auto max-w-[92%]"}`}>
                  <p className={`mb-2 flex items-center gap-2 text-xs font-semibold text-white/60 ${empty ? "justify-center" : ""}`}>
                    <span className="h-2 w-2 rounded-full bg-lime" aria-hidden />
                    {c.name}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-white md:text-base">
                    {renderText(m.text)}
                  </p>
                </div>
              ),
            )}

            {empty && (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {t.quick.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => submit(q)}
                    className="min-h-[44px] rounded-full border border-white/[0.12] bg-[#2F2F34] px-4 py-2 text-sm text-white/90 transition-colors hover:border-lime hover:text-lime focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {lastOptions && (
              <div className="mt-[-8px] mr-auto w-full max-w-[560px]">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <p id={groupId} className="text-xs font-semibold text-white/60">
                    {lastOptions.multi ? optionsCopy[locale].multi : optionsCopy[locale].single}
                  </p>
                  <div className="flex items-center gap-3">
                    <p className="hidden text-xs text-white/60 sm:block">{optionsCopy[locale].hint}</p>
                    {budget && Object.keys(budget.sets).length > 1 && (
                      <div role="group" aria-label={optionsCopy[locale].currency} className="flex gap-1">
                        {Object.keys(budget.sets).map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            aria-pressed={budgetCur === cur}
                            onClick={() => {
                              setCurPick(cur);
                              setBudgetCurrency(cur);
                            }}
                            className={`min-h-[32px] rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime ${
                              budgetCur === cur ? "border-lime text-lime" : "border-white/[0.12] text-white/70 hover:border-lime/60"
                            }`}
                          >
                            {CURRENCY_SYMBOL[cur] ?? cur}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div
                  role="group"
                  aria-labelledby={groupId}
                  className={`grid gap-2 ${lastOptions.items.length > 3 ? "sm:grid-cols-2" : ""}`}
                >
                  {lastOptions.items.map((label, i) => {
                    const on = lastOptions.multi ? picked.includes(label) : chosen === label;
                    const isOther = !lastOptions.multi && chosen !== null && chosen !== label;
                    return (
                      <motion.button
                        key={label}
                        type="button"
                        aria-pressed={on}
                        disabled={isOther}
                        onClick={() => (lastOptions.multi ? toggle(label) : chooseOne(label))}
                        initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.22, delay: reduceMotion ? 0 : i * 0.04 }}
                        className={`group flex w-full min-h-[48px] items-center gap-3 rounded-[14px] border bg-[#2F2F34] px-3 py-2.5 text-left text-[15px] text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime disabled:cursor-default disabled:border-white/[0.08] disabled:text-white/60 ${
                          on
                            ? "border-lime"
                            : "border-white/[0.12] enabled:hover:border-lime/60 enabled:hover:bg-white/[0.04]"
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold ${
                            on ? "border-lime text-lime" : "border-white/20 text-white/70"
                          }`}
                        >
                          {String.fromCharCode(65 + i)}
                        </span>
                        <span className="flex-1">{label}</span>
                        {lastOptions.multi ? (
                          <span
                            aria-hidden
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border-2 ${
                              on ? "border-lime bg-lime" : "border-white/30"
                            }`}
                          >
                            {on && <Check size={14} strokeWidth={3} className="text-charcoal" />}
                          </span>
                        ) : (
                          <span
                            aria-hidden
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              on ? "border-lime" : "border-white/30 group-hover:border-lime/60"
                            }`}
                          >
                            {on && <span className="h-2.5 w-2.5 rounded-full bg-lime" />}
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
                {lastOptions.multi && (
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      disabled={picked.length === 0}
                      onClick={sendPicked}
                      className="min-h-[44px] rounded-full bg-lime px-5 text-sm font-semibold text-charcoal transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-30"
                    >
                      {picked.length > 0 ? `${optionsCopy[locale].send} (${picked.length})` : optionsCopy[locale].send}
                    </button>
                  </div>
                )}
              </div>
            )}

            {typing && (
              <div className="mr-auto rounded-[18px] border border-white/[0.08] bg-[#2F2F34] px-5 py-4">
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-white/60">
                  <span className="h-2 w-2 rounded-full bg-lime" aria-hidden />
                  {c.name}
                </p>
                <span className="inline-flex gap-1 py-2" role="status" aria-label="…">
                  {[0, 150, 300].map((d) => (
                    <span
                      key={d}
                      style={{ animationDelay: `${d}ms` }}
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/70 motion-reduce:animate-none"
                    />
                  ))}
                </span>
              </div>
            )}
          </div>
        </div>

        <div
          ref={composerRef}
          className="diag-content-in relative z-10 shrink-0 bg-gradient-to-t from-charcoal from-70% to-charcoal/0 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
        >
          <div className="mx-auto w-full max-w-[760px]">
            <form
              className="flex items-end gap-2 rounded-[24px] border border-white/[0.12] bg-[#2F2F34] py-2 pl-5 pr-2 focus-within:border-lime/60"
              onSubmit={(e) => {
                e.preventDefault();
                submit(input);
              }}
            >
              <textarea
                ref={areaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit(input);
                  }
                }}
                placeholder={t.inputPh}
                aria-label={t.inputAria}
                className="max-h-36 min-h-[44px] flex-1 resize-none bg-transparent py-[10px] text-base leading-6 text-white placeholder:text-white/50 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canSend}
                aria-label={t.sendAria}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime text-charcoal transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-30"
              >
                <ArrowUp size={20} strokeWidth={2.5} aria-hidden />
              </button>
            </form>

            {showPrivacy && (
              <div className="mt-2 max-h-36 space-y-2 overflow-y-auto text-xs leading-relaxed text-white/60">
                {privacy[locale].items.map((item) => (
                  <p key={item}>{item}</p>
                ))}
              </div>
            )}
            <p className="mt-2 px-2 text-center text-xs leading-snug text-white/60">
              {privacy[locale].short}{" "}
              <button
                type="button"
                onClick={() => setShowPrivacy((v) => !v)}
                aria-expanded={showPrivacy}
                className="inline-flex min-h-[44px] items-center font-semibold text-lime underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lime sm:min-h-0"
              >
                {privacy[locale].toggle}
              </button>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
