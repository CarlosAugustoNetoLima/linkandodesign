export const DIAG_FROM_KEY = "linkando:diag-from";
const HERO_H_KEY = "linkando:hero-h";

type DiagOrigin = { top: number; left: number; width: number; height: number };

// Guarda o retângulo do box do hero da home antes de ir para /diagnostico,
// para o box da página expandir a partir dele.
export function rememberDiagOrigin() {
  try {
    const el = document.querySelector<HTMLElement>("[data-diag-origin]");
    if (!el) {
      sessionStorage.removeItem(DIAG_FROM_KEY);
      return;
    }
    const r = el.getBoundingClientRect();
    sessionStorage.setItem(HERO_H_KEY, String(r.height));
    if (r.bottom <= 0 || r.top >= window.innerHeight) {
      sessionStorage.removeItem(DIAG_FROM_KEY);
      return;
    }
    sessionStorage.setItem(
      DIAG_FROM_KEY,
      JSON.stringify({ top: r.top, left: r.left, width: r.width, height: r.height }),
    );
  } catch {}
}

// Lê e remove a origem guardada. Devolve null se ausente ou inválida.
export function takeDiagOrigin(): DiagOrigin | null {
  try {
    const raw = sessionStorage.getItem(DIAG_FROM_KEY);
    sessionStorage.removeItem(DIAG_FROM_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    const ok = [v?.top, v?.left, v?.width, v?.height].every((n) => typeof n === "number" && Number.isFinite(n));
    return ok ? { top: v.top, left: v.left, width: v.width, height: v.height } : null;
  } catch {
    return null;
  }
}

// Altura do box do hero vista pela última vez, para o caminho de volta encolher até ela.
export function lastHeroHeight(): number | null {
  try {
    const n = Number(sessionStorage.getItem(HERO_H_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function rememberHeroHeight() {
  try {
    const el = document.querySelector<HTMLElement>("[data-diag-origin]");
    if (el) sessionStorage.setItem(HERO_H_KEY, String(el.getBoundingClientRect().height));
  } catch {}
}
