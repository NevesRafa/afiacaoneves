/**
 * Ponte Pet — utilitários compartilhados.
 * Sem build: usa ES Modules direto no navegador + Supabase via CDN.
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */

export const isConfigured = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("SEU-PROJETO") &&
  !SUPABASE_ANON_KEY.includes("SUA-CHAVE")
);

export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/* ------------------------------------------------------------------ */
/* Seletores e textos                                                  */
/* ------------------------------------------------------------------ */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function formatDateBR(value) {
  if (!value) return "—";
  // Evita o deslocamento de fuso em datas "YYYY-MM-DD".
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTimeBR(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const STATUS_LABELS = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  fechada: "Fechada",
};

export const STATUS_CLASSES = {
  aberta: "pp-badge-open",
  em_andamento: "pp-badge-matching",
  fechada: "pp-badge-closed",
};

export function statusLabel(status) {
  return STATUS_LABELS[status] || status || "—";
}

export function statusBadge(status) {
  return `<span class="pp-badge ${STATUS_CLASSES[status] || "pp-badge-muted"}">${escapeHtml(statusLabel(status))}</span>`;
}

/* ------------------------------------------------------------------ */
/* Telefone / WhatsApp                                                 */
/* ------------------------------------------------------------------ */

export function onlyDigits(value) {
  return String(value ?? "").replace(/\D+/g, "");
}

/**
 * Máscara brasileira: (XX) 9XXXX-XXXX
 * Aceita 10 dígitos (fixo) ou 11 (celular) durante a digitação.
 */
export function formatBRPhone(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;

  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);

  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  if (rest.length <= 8) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5, 9)}`;
}

export function isValidBRMobile(value) {
  const digits = onlyDigits(value);
  return digits.length === 11 && digits[2] === "9";
}

/** Converte (19) 99999-9999 para 5519999999999. */
export function waNumber(value) {
  let digits = onlyDigits(value);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits;
}

export function waLink(phone, message = "") {
  const base = `https://wa.me/${waNumber(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function setupPhoneMask(input) {
  if (!input) return;
  input.setAttribute("inputmode", "numeric");
  input.setAttribute("autocomplete", "tel");
  input.setAttribute("maxlength", "15");
  const apply = () => {
    input.value = formatBRPhone(input.value);
  };
  input.addEventListener("input", apply);
  input.addEventListener("blur", apply);
  if (input.value) apply();
}

/* ------------------------------------------------------------------ */
/* Formulários                                                         */
/* ------------------------------------------------------------------ */

export function clearFormErrors(form) {
  $$(".has-error", form).forEach((field) => field.classList.remove("has-error"));
  $$(".pp-error-text", form).forEach((error) => {
    error.textContent = "";
    error.style.display = "none";
  });
  $$(".pp-alert", form).forEach((alert) => alert.remove());
}

export function setFieldError(input, message) {
  const field = input.closest(".pp-field") || input.closest(".pp-check") || input.parentElement;
  if (field) field.classList.add("has-error");

  const holder = input.closest(".pp-field");
  if (!holder) return;

  let error = holder.querySelector(".pp-error-text");
  if (!error) {
    error = document.createElement("span");
    error.className = "pp-error-text";
    holder.appendChild(error);
  }
  error.textContent = message;
  error.style.display = "block";
}

export function showFormAlert(form, message, type = "danger") {
  const alert = document.createElement("div");
  alert.className = `pp-alert pp-alert-${type}`;
  alert.innerHTML = `<span>${escapeHtml(message)}</span>`;
  form.prepend(alert);
  alert.scrollIntoView({ behavior: "smooth", block: "center" });
  return alert;
}

export function setLoading(button, loading, loadingText = "Enviando...") {
  if (!button) return;
  if (loading) {
    button.dataset.originalText = button.innerHTML;
    button.disabled = true;
    button.innerHTML = loadingText;
  } else {
    button.disabled = false;
    if (button.dataset.originalText) button.innerHTML = button.dataset.originalText;
  }
}

export function checkedValues(container) {
  return $$('input[type="checkbox"]:checked', container).map((input) => input.value);
}

export function validateCheckboxGroup(container, message) {
  const values = checkedValues(container);
  if (!values.length) {
    const first = container.querySelector('input[type="checkbox"]');
    if (first) setFieldError(first, message);
    return null;
  }
  return values;
}

/** Rola suavemente até um elemento, compensando o header fixo. */
export function scrollToId(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const header = $(".pp-header");
  const offset = (header?.offsetHeight || 0) + 12;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: "smooth" });
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

export function toast(message, type = "success", duration = 4200) {
  let holder = $(".pp-toasts");
  if (!holder) {
    holder = document.createElement("div");
    holder.className = "pp-toasts";
    holder.setAttribute("aria-live", "polite");
    document.body.appendChild(holder);
  }
  const item = document.createElement("div");
  item.className = `pp-toast ${type}`;
  item.innerHTML = `<span>${escapeHtml(message)}</span>`;
  holder.appendChild(item);
  window.setTimeout(() => {
    item.style.opacity = "0";
    item.style.transform = "translateY(6px)";
    window.setTimeout(() => item.remove(), 220);
  }, duration);
}

export function initHeader() {
  const header = $(".pp-header");
  const toggle = $(".pp-menu-toggle");
  if (!header || !toggle) return;

  toggle.addEventListener("click", () => {
    const open = header.classList.toggle("menu-open");
    toggle.setAttribute("aria-expanded", String(open));
  });

  $$(".pp-nav a", header).forEach((link) => {
    link.addEventListener("click", () => {
      header.classList.remove("menu-open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });
}

/** Bloqueia a página com um aviso amigável quando o Supabase não está configurado. */
export function requireConfigured(container) {
  if (isConfigured) return true;
  if (!container) return false;
  container.innerHTML = `
    <div class="pp-alert pp-alert-warning" style="max-width:720px">
      <div>
        <strong>Banco ainda não conectado.</strong><br>
        Preencha <code>ponte-pet/assets/config.js</code> com a URL e a chave
        <code>anon public</code> do seu projeto Supabase. Depois rode o SQL em
        <code>ponte-pet/sql/schema.sql</code>.
      </div>
    </div>`;
  return false;
}

/** Verifica se a sessão atual pertence a um administrador. */
export async function checkAdmin() {
  if (!supabase) return { ok: false, reason: "not-configured" };
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { ok: false, reason: "no-session" };

  const { data, error } = await supabase.rpc("is_admin");
  if (error) return { ok: false, reason: "rpc-error", error };
  if (!data) return { ok: false, reason: "not-admin" };
  return { ok: true, session };
}

/** Protege uma página administrativa. */
export async function requireAdmin({ loginUrl = "/ponte-pet/admin.html" } = {}) {
  const result = await checkAdmin();
  if (result.ok) return result;

  if (result.reason === "no-session") {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`${loginUrl}?next=${next}`);
    return null;
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Match (compartilhado com o painel)                                  */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "e", "em", "no", "na", "nos", "nas",
  "a", "o", "as", "os", "para", "com", "por", "ao", "aos", "regiao",
  "centro", "bairro", "cidade", "jardim", "jardins", "vila",
  "parque", "residencial", "sitio", "rural", "sp",
]);

function tokens(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function cityMatches(vaga, freelancer) {
  const wanted = tokens(vaga.cidade_bairro);
  const base = tokens(freelancer.cidade_base);
  const regions = tokens(freelancer.regioes_atendidas);

  const cityOverlap = wanted.some((token) => base.includes(token));
  const regionOverlap = wanted.some((token) => regions.includes(token));
  return { city: cityOverlap, region: regionOverlap };
}

function materialStatus(vaga, freelancer) {
  const items = freelancer.material_proprio || [];
  const hasTools = items.includes("Tenho máquina/lâminas") || items.includes("Tenho tesouras");
  const usesLocal = items.includes("Não tenho (uso do local)");

  if (vaga.exige_material === "Sim, precisa levar") {
    return hasTools
      ? { ok: true, bonus: true, reason: "Tem material próprio" }
      : { ok: false, bonus: false, reason: "Não tem material próprio" };
  }

  if (vaga.exige_material === "Não, fornecemos aqui") {
    return { ok: true, bonus: usesLocal, reason: usesLocal ? "Prefere usar o material do banho e tosa" : "Aceita material do banho e tosa" };
  }

  return { ok: true, bonus: hasTools || usesLocal, reason: "Material indiferente" };
}

function weekdayKey(date) {
  // 1 = segunda ... 7 = domingo
  const day = date.getDay();
  return { 0: 7, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6 }[day];
}

function availabilityBonus(vaga, freelancer) {
  const days = freelancer.dias_disponiveis || [];
  const anyDay = days.includes("Qualquer dia (com aviso prévio)");
  if (anyDay) return { bonus: true, reason: "Aceita qualquer dia com aviso" };

  if (vaga.urgencia_data === "Este fim de semana") {
    if (days.includes("Sábado") || days.includes("Domingo")) {
      return { bonus: true, reason: "Disponível no fim de semana" };
    }
    return { bonus: false, reason: "" };
  }

  if (vaga.urgencia_data === "Data específica" && vaga.data_especifica) {
    const date = new Date(`${vaga.data_especifica}T12:00:00`);
    const key = weekdayKey(date);
    if (key >= 1 && key <= 5 && days.includes("Seg a Sex")) {
      return { bonus: true, reason: "Disponível na data" };
    }
    if (key === 6 && days.includes("Sábado")) {
      return { bonus: true, reason: "Disponível na data" };
    }
    if (key === 7 && days.includes("Domingo")) {
      return { bonus: true, reason: "Disponível na data" };
    }
    return { bonus: false, reason: "" };
  }

  // Hoje/Amanhã: confere hoje e amanhã (aproximação suficiente para triagem).
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  const keys = [weekdayKey(today), weekdayKey(tomorrow)];

  if (keys.some((key) => key >= 1 && key <= 5) && days.includes("Seg a Sex")) {
    return { bonus: true, reason: "Disponível na semana" };
  }
  if (keys.includes(6) && days.includes("Sábado")) {
    return { bonus: true, reason: "Disponível no fim de semana" };
  }
  if (keys.includes(7) && days.includes("Domingo")) {
    return { bonus: true, reason: "Disponível no fim de semana" };
  }

  return { bonus: false, reason: "" };
}

/**
 * Score simples de 0 a 100.
 *  - Especialidades em comum: até 50
 *  - Cidade/região: até 25
 *  - Material: até 15
 *  - Disponibilidade: até 10
 */
export function scoreFreelancer(vaga, freelancer) {
  const required = vaga.especialidades_necessarias || [];
  const offered = freelancer.especialidades || [];
  const overlap = required.filter((item) => offered.includes(item));

  const specialtyScore = required.length
    ? (overlap.length / required.length) * 50
    : 0;

  const location = cityMatches(vaga, freelancer);
  const cityScore = location.city ? 25 : location.region ? 15 : 0;

  const material = materialStatus(vaga, freelancer);
  const materialScore = material.ok ? (material.bonus ? 15 : 8) : 0;

  const availability = availabilityBonus(vaga, freelancer);
  const availabilityScore = availability.bonus ? 10 : 0;

  const total = Math.round(specialtyScore + cityScore + materialScore + availabilityScore);

  const reasons = [];
  if (overlap.length) {
    reasons.push(
      overlap.length === required.length
        ? "Atende todas as especialidades"
        : `${overlap.length}/${required.length} especialidades`
    );
  }
  if (location.city) reasons.push("Mesma cidade");
  else if (location.region) reasons.push("Atende a região");
  if (material.reason) reasons.push(material.reason);
  if (availability.reason) reasons.push(availability.reason);

  return {
    score: Math.min(100, total),
    overlap,
    location,
    material,
    availability,
    reasons,
  };
}

export function matchLabel(score) {
  if (score >= 75) return "Ótimo match";
  if (score >= 50) return "Bom match";
  if (score >= 25) return "Compatível";
  return "Baixo match";
}

export function matchClass(score) {
  if (score >= 75) return "pp-badge-verified";
  if (score >= 50) return "pp-badge-matching";
  if (score >= 25) return "pp-badge-open";
  return "pp-badge-muted";
}

/* ------------------------------------------------------------------ */
/* Clipboard                                                           */
/* ------------------------------------------------------------------ */

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
