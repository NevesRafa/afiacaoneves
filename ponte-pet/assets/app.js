/**
 * Ponte Pet — página pública.
 * Envia os dois formulários direto para o Supabase (INSERT anônimo).
 */

import {
  $, $$, supabase, isConfigured, initHeader, setupPhoneMask, isValidBRMobile,
  checkedValues, setFieldError, clearFormErrors,
  showFormAlert, setLoading, toast, scrollToId, waLink, escapeHtml,
} from "./shared.js";
import { ADMIN_WHATSAPP, REGION_LABEL } from "./config.js";

const SPECIALTY_NAMES = [
  "Banho/Secagem",
  "Tosa Higiênica",
  "Tosa Máquina",
  "Tosa Tesoura",
  "Raças Grandes",
  "Felinos",
];

function friendlyError(error) {
  if (!error) return "Não foi possível enviar. Tente novamente.";
  const message = String(error.message || "");
  if (/row-level security|permission denied|policy/i.test(message)) {
    return "O banco ainda não está com as permissões corretas. Rode o schema.sql no Supabase.";
  }
  if (/relation .* does not exist|schema cache/i.test(message)) {
    return "As tabelas ainda não foram criadas. Rode o schema.sql no Supabase.";
  }
  if (/invalid input value for enum|violates check constraint/i.test(message)) {
    return "Algum campo veio em formato inesperado. Revise as opções e tente novamente.";
  }
  return message || "Não foi possível enviar. Tente novamente.";
}

function showSuccess(form, successBox, title, text, extraHtml = "") {
  form.hidden = true;
  successBox.hidden = false;
  successBox.innerHTML = `
    <div class="pp-alert pp-alert-success" style="display:block">
      <strong style="display:block;font-size:17px;margin-bottom:6px">${escapeHtml(title)}</strong>
      <span>${escapeHtml(text)}</span>
      ${extraHtml}
    </div>
    <button type="button" class="pp-btn pp-btn-ghost pp-btn-sm pp-mt-2" data-reset-form>
      Fazer outro cadastro
    </button>`;
  successBox.querySelector("[data-reset-form]")?.addEventListener("click", () => {
    form.reset();
    // Reaplica o estado condicional (ex.: campo de data específica).
    form.querySelectorAll("[data-sync-on-reset]").forEach((node) => {
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
    form.hidden = false;
    successBox.hidden = true;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  successBox.scrollIntoView({ behavior: "smooth", block: "center" });
}

function validatePhone(input) {
  if (!input) return true;
  if (!isValidBRMobile(input.value)) {
    setFieldError(input, "Informe um celular com DDD no formato (XX) 9XXXX-XXXX.");
    input.focus();
    return false;
  }
  return true;
}

function validateGroup(container, message) {
  if (!container) return true;
  if (!checkedValues(container).length) {
    const first = container.querySelector('input[type="checkbox"]');
    if (first) {
      setFieldError(first, message);
      first.focus();
    }
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Visitas (piloto)                                                    */
/* ------------------------------------------------------------------ */

function trackVisit() {
  if (!isConfigured || !supabase) return;

  // Conta uma visita por sessão do navegador, sem inflar com reloads.
  try {
    if (sessionStorage.getItem("pp_visit_logged")) return;
    sessionStorage.setItem("pp_visit_logged", "1");
  } catch {
    // sessionStorage bloqueado: segue contando.
  }

  supabase
    .from("page_views")
    .insert({
      page: "ponte-pet",
      referrer: document.referrer ? document.referrer.slice(0, 500) : null,
      user_agent: navigator.userAgent.slice(0, 500),
    })
    .then(({ error }) => {
      if (error) console.info("[Ponte Pet] visita não registrada:", error.message);
    });
}

/* ------------------------------------------------------------------ */
/* Formulário A — Freelancer                                           */
/* ------------------------------------------------------------------ */

function setupFreelancerForm() {
  const form = $("#freela-form");
  if (!form) return;

  const success = $("#freela-success");
  const specialties = $("#freela-especialidades");
  const materials = $("#freela-material");
  const days = $("#freela-dias");
  const phone = $("#freela-whatsapp");
  const submit = form.querySelector('button[type="submit"]');

  setupPhoneMask(phone);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormErrors(form);

    if (!isConfigured || !supabase) {
      showFormAlert(form, "O banco ainda não foi conectado. Preencha ponte-pet/assets/config.js e rode o schema.sql.", "warning");
      return;
    }

    const validNative = form.reportValidity();
    const validPhone = validatePhone(phone);
    const validSpecialties = validateGroup(specialties, "Escolha pelo menos uma especialidade.");
    const validMaterials = validateGroup(materials, "Informe pelo menos uma opção de material.");
    const validDays = validateGroup(days, "Escolha pelo menos um dia de disponibilidade.");

    if (!validNative || !validPhone || !validSpecialties || !validMaterials || !validDays) {
      showFormAlert(form, "Confira os campos destacados antes de enviar.", "danger");
      return;
    }

    const payload = {
      nome: $("#freela-nome").value.trim(),
      whatsapp: phone.value.trim(),
      cidade_base: $("#freela-cidade").value.trim(),
      regioes_atendidas: $("#freela-regioes").value.trim(),
      especialidades: checkedValues(specialties),
      experiencia: $("#freela-experiencia").value,
      material_proprio: checkedValues(materials),
      dias_disponiveis: checkedValues(days),
      modelo_preferido: $("#freela-modelo").value,
      pretensao_diaria: $("#freela-pretensao").value.trim() || null,
      instagram_portfolio: $("#freela-instagram").value.trim() || null,
      aceite_lgpd: $("#freela-lgpd").checked,
    };

    setLoading(submit, true, "Enviando cadastro...");
    const { error } = await supabase.from("freelancers").insert(payload);
    setLoading(submit, false);

    if (error) {
      showFormAlert(form, friendlyError(error), "danger");
      console.error("[Ponte Pet] erro ao cadastrar freelancer:", error);
      return;
    }

    const firstName = payload.nome.split(" ")[0];
    showSuccess(
      form,
      success,
      "Cadastro enviado!",
      `Obrigado, ${firstName}. Seu perfil entrou na fila da Ponte Pet. Se aparecer uma vaga compatível na sua região, nossa equipe chama você no WhatsApp para confirmar o interesse antes de compartilhar seu contato.`,
      `<p class="pp-small pp-mt-2">Dúvida? <a href="${waLink(ADMIN_WHATSAPP, "Oi! Acabei de me cadastrar como freelancer na Ponte Pet.")}" target="_blank" rel="noopener" style="font-weight:700;color:inherit;text-decoration:underline">Fale com a Ponte Pet</a>.</p>`
    );
    toast("Cadastro enviado com sucesso.", "success");
  });
}

/* ------------------------------------------------------------------ */
/* Formulário B — Dono / Gestor                                        */
/* ------------------------------------------------------------------ */

function setupOwnerForm() {
  const form = $("#dono-form");
  if (!form) return;

  const success = $("#dono-success");
  const specialties = $("#vaga-especialidades");
  const phone = $("#vaga-whatsapp");
  const urgency = $("#vaga-urgencia");
  const dateField = $("#vaga-data-field");
  const dateInput = $("#vaga-data");
  const submit = form.querySelector('button[type="submit"]');

  setupPhoneMask(phone);

  const syncDate = () => {
    const isSpecific = urgency.value === "Data específica";
    dateField.hidden = !isSpecific;
    dateInput.required = isSpecific;
    if (isSpecific) {
      const today = new Date();
      const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
        .toISOString().slice(0, 10);
      dateInput.min = iso;
    } else {
      dateInput.value = "";
    }
  };
  urgency.addEventListener("change", syncDate);
  syncDate();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormErrors(form);

    if (!isConfigured || !supabase) {
      showFormAlert(form, "O banco ainda não foi conectado. Preencha ponte-pet/assets/config.js e rode o schema.sql.", "warning");
      return;
    }

    const validNative = form.reportValidity();
    const validPhone = validatePhone(phone);
    const validSpecialties = validateGroup(specialties, "Escolha pelo menos uma especialidade necessária.");

    if (!validNative || !validPhone || !validSpecialties) {
      showFormAlert(form, "Confira os campos destacados antes de enviar.", "danger");
      return;
    }

    const payload = {
      nome_petshop: $("#vaga-petshop").value.trim(),
      nome_responsavel: $("#vaga-responsavel").value.trim(),
      whatsapp: phone.value.trim(),
      cidade_bairro: $("#vaga-cidade").value.trim(),
      urgencia_data: urgency.value,
      data_especifica: urgency.value === "Data específica" ? dateInput.value : null,
      especialidades_necessarias: checkedValues(specialties),
      exige_material: $("#vaga-material").value,
      pagamento_oferecido: $("#vaga-pagamento").value.trim(),
      observacoes: $("#vaga-observacoes").value.trim() || null,
      aceite_lgpd: $("#vaga-lgpd").checked,
      status: "aberta",
    };

    setLoading(submit, true, "Enviando pedido...");
    const { error } = await supabase.from("vagas").insert(payload);
    setLoading(submit, false);

    if (error) {
      showFormAlert(form, friendlyError(error), "danger");
      console.error("[Ponte Pet] erro ao cadastrar vaga:", error);
      return;
    }

    const when = payload.urgencia_data === "Data específica" && payload.data_especifica
      ? `para ${new Date(`${payload.data_especifica}T12:00:00`).toLocaleDateString("pt-BR")}`
      : `para ${payload.urgencia_data.toLowerCase()}`;

    const summary = [
      "Novo pedido na Ponte Pet",
      `Banho e tosa: ${payload.nome_petshop}`,
      `Responsável: ${payload.nome_responsavel}`,
      `Cidade/bairro: ${payload.cidade_bairro}`,
      `Quando: ${when}`,
      `Especialidades: ${payload.especialidades_necessarias.join(", ")}`,
      `Material: ${payload.exige_material}`,
      `Pagamento: ${payload.pagamento_oferecido}`,
      payload.observacoes ? `Observações: ${payload.observacoes}` : "",
      `WhatsApp: ${payload.whatsapp}`,
    ].filter(Boolean).join("\n");

    showSuccess(
      form,
      success,
      "Pedido enviado!",
      `Recebemos o chamado do ${payload.nome_petshop}. Nossa equipe vai cruzar cidade, especialidades e disponibilidade e chamar você no WhatsApp com os profissionais compatíveis.`,
      `<div class="pp-row pp-mt-2">
        <a class="pp-btn pp-btn-sm" href="${waLink(ADMIN_WHATSAPP, summary)}" target="_blank" rel="noopener">Avisar a Ponte Pet no WhatsApp</a>
        <span class="pp-small">Opcional — agiliza o atendimento.</span>
      </div>`
    );
    toast("Pedido enviado com sucesso.", "success");
  });
}

/* ------------------------------------------------------------------ */
/* Inicialização                                                       */
/* ------------------------------------------------------------------ */

document.addEventListener("DOMContentLoaded", () => {
  initHeader();
  setupFreelancerForm();
  setupOwnerForm();
  trackVisit();

  // Permite links como /ponte-pet/?form=dono#form-dono
  const params = new URLSearchParams(window.location.search);
  const wanted = params.get("form");
  if (wanted === "freelancer") scrollToId("form-freelancer");
  if (wanted === "dono") scrollToId("form-dono");

  // Ano do rodapé
  const year = $("#pp-year");
  if (year) year.textContent = String(new Date().getFullYear());

  // Pequeno destaque na região
  $$("[data-region]").forEach((node) => {
    node.textContent = REGION_LABEL;
  });

  // Se o Supabase não estiver configurado, avisa apenas no console (sem poluir a página).
  if (!isConfigured) {
    console.info("[Ponte Pet] Supabase ainda não configurado. Preencha ponte-pet/assets/config.js.");
  }
});
