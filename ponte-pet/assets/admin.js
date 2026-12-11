/**
 * Ponte Pet — painel administrativo.
 * Login via Supabase Auth + leitura/edição protegida por RLS (is_admin).
 */

import {
  $, supabase, isConfigured, initHeader, checkAdmin, requireConfigured,
  statusLabel, statusBadge, STATUS_LABELS, formatDateBR, formatDateTimeBR,
  escapeHtml, toast, waLink, copyText, scoreFreelancer, matchLabel, matchClass,
  setLoading, normalizeText,
} from "./shared.js";

const state = {
  vagas: [],
  freelancers: [],
  views: [],
  filter: "todas",
  search: "",
  selectedId: null,
  showAllMatches: false,
  includePhone: false,
  userEmail: "",
};

let els = {};

/* ------------------------------------------------------------------ */
/* Inicialização                                                       */
/* ------------------------------------------------------------------ */

document.addEventListener("DOMContentLoaded", async () => {
  initHeader();
  els = {
    setup: $("#setup-warning"),
    login: $("#login-view"),
    panel: $("#panel-view"),
    loginForm: $("#login-form"),
    loginError: $("#login-error"),
    loginSubmit: $("#login-submit"),
    userEmail: $("#user-email"),
    logout: $("#btn-logout"),
    filter: $("#filtro-status"),
    refresh: $("#btn-refresh"),
    vagasList: $("#vagas-list"),
    freelancersList: $("#freelancers-list"),
    search: $("#busca-freelancer"),
    panelAlert: $("#panel-alert"),
    statAbertas: $("#stat-abertas"),
    statAndamento: $("#stat-andamento"),
    statFreelancers: $("#stat-freelancers"),
    statVisitas: $("#stat-visitas"),
    drawer: $("#vaga-drawer"),
    backdrop: $("#drawer-backdrop"),
    drawerTitle: $("#drawer-title"),
    drawerSubtitle: $("#drawer-subtitle"),
    drawerBody: $("#drawer-body"),
    drawerClose: $("#drawer-close"),
  };

  const year = $("#pp-year");
  if (year) year.textContent = String(new Date().getFullYear());

  if (!isConfigured || !supabase) {
    showSetup();
    return;
  }

  setupEvents();

  const result = await checkAdmin();
  if (result.ok) {
    showPanel(result.session);
  } else if (result.reason === "no-session") {
    showLogin();
  } else if (result.reason === "not-admin") {
    await supabase.auth.signOut();
    showLogin("Esta conta não tem permissão de administrador. Fale com a Ponte Pet.");
  } else if (result.reason === "rpc-error") {
    showLogin("A função is_admin não existe no banco. Rode o schema.sql no Supabase.");
    console.error("[Ponte Pet] erro em is_admin:", result.error);
  } else {
    showLogin();
  }
});

function showSetup() {
  if (els.login) els.login.hidden = true;
  if (els.panel) els.panel.hidden = true;
  requireConfigured(els.setup);
}

function showLogin(message = "") {
  if (els.setup) els.setup.innerHTML = "";
  if (els.panel) els.panel.hidden = true;
  if (els.login) els.login.hidden = false;
  if (els.loginError) {
    els.loginError.hidden = !message;
    els.loginError.textContent = message;
  }
}

function showPanel(session) {
  if (els.setup) els.setup.innerHTML = "";
  if (els.login) els.login.hidden = true;
  if (els.panel) els.panel.hidden = false;
  state.userEmail = session?.user?.email || "";
  if (els.userEmail) els.userEmail.textContent = state.userEmail;
  loadData();
}

/* ------------------------------------------------------------------ */
/* Eventos                                                             */
/* ------------------------------------------------------------------ */

function setupEvents() {
  els.loginForm?.addEventListener("submit", handleLogin);
  els.logout?.addEventListener("click", handleLogout);
  els.filter?.addEventListener("change", () => {
    state.filter = els.filter.value;
    renderVagas();
  });
  els.refresh?.addEventListener("click", loadData);
  els.search?.addEventListener("input", () => {
    state.search = els.search.value;
    renderFreelancers();
  });
  els.drawerClose?.addEventListener("click", closeDrawer);
  els.backdrop?.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDrawer();
  });

  els.vagasList?.addEventListener("click", (event) => {
    const open = event.target.closest("[data-open-vaga]");
    if (open) openVaga(open.dataset.openVaga);
  });
  els.vagasList?.addEventListener("change", (event) => {
    const select = event.target.closest("[data-status-vaga]");
    if (select) updateStatus(select.dataset.statusVaga, select.value);
  });

  els.freelancersList?.addEventListener("click", (event) => {
    const copy = event.target.closest("[data-copy-freela]");
    if (copy) copyFreelancerById(copy.dataset.copyFreela, false);
  });

  els.drawerBody?.addEventListener("click", (event) => {
    const statusReset = event.target.closest("[data-drawer-refresh]");
    if (statusReset && state.selectedId) {
      renderDrawer(findVaga(state.selectedId));
      return;
    }

    const copy = event.target.closest("[data-copy-freela]");
    if (copy) {
      copyFreelancerById(copy.dataset.copyFreela, state.includePhone);
      return;
    }

    const showAll = event.target.closest("#match-show-all");
    if (showAll) {
      state.showAllMatches = showAll.checked;
      renderMatches(findVaga(state.selectedId));
      return;
    }

    const includePhone = event.target.closest("#incluir-telefone");
    if (includePhone) {
      state.includePhone = includePhone.checked;
      renderMatches(findVaga(state.selectedId));
    }
  });

  els.drawerBody?.addEventListener("change", (event) => {
    const select = event.target.closest("[data-drawer-status]");
    if (select) updateStatus(select.dataset.drawerStatus, select.value);
  });

  // Mantém a sessão sincronizada se o usuário sair em outra aba.
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") showLogin();
  });
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

async function handleLogin(event) {
  event.preventDefault();
  if (!els.loginForm) return;

  if (els.loginError) els.loginError.hidden = true;
  const email = $("#login-email").value.trim();
  const password = $("#login-password").value;

  setLoading(els.loginSubmit, true, "Entrando...");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    setLoading(els.loginSubmit, false);
    if (els.loginError) {
      els.loginError.hidden = false;
      els.loginError.textContent = /invalid login credentials/i.test(error.message)
        ? "E-mail ou senha incorretos."
        : error.message;
    }
    return;
  }

  const admin = await checkAdmin();
  setLoading(els.loginSubmit, false);

  if (!admin.ok) {
    await supabase.auth.signOut();
    if (els.loginError) {
      els.loginError.hidden = false;
      els.loginError.textContent = admin.reason === "rpc-error"
        ? "A função is_admin não existe. Rode o schema.sql no Supabase."
        : "Esta conta não tem permissão de administrador.";
    }
    return;
  }

  els.loginForm.reset();
  showPanel(data.session);
  toast("Bem-vindo ao painel.", "success");
}

async function handleLogout() {
  await supabase.auth.signOut();
  state.selectedId = null;
  closeDrawer();
  showLogin();
  toast("Sessão encerrada.", "success");
}

/* ------------------------------------------------------------------ */
/* Dados                                                               */
/* ------------------------------------------------------------------ */

async function loadData() {
  if (!supabase) return;
  if (els.panelAlert) els.panelAlert.innerHTML = "";
  setLoading(els.refresh, true, "Atualizando...");

  const sinceViews = new Date(Date.now() - 7 * 86400000).toISOString();
  const [vagasRes, freelasRes, viewsRes] = await Promise.all([
    supabase.from("vagas").select("*").order("created_at", { ascending: false }),
    supabase.from("freelancers").select("*").order("created_at", { ascending: false }),
    supabase.from("page_views").select("created_at").gte("created_at", sinceViews),
  ]);

  setLoading(els.refresh, false);

  if (vagasRes.error || freelasRes.error) {
    const error = vagasRes.error || freelasRes.error;
    if (els.panelAlert) {
      els.panelAlert.innerHTML = `
        <div class="pp-alert pp-alert-danger" style="margin-bottom:18px">
          <div>
            <strong>Não foi possível carregar os dados.</strong><br>
            ${escapeHtml(error.message)}
            ${/relation .* does not exist|schema cache/i.test(error.message)
              ? "<br>Rode o arquivo <code>ponte-pet/sql/schema.sql</code> no SQL Editor do Supabase."
              : ""}
          </div>
        </div>`;
    }
    console.error("[Ponte Pet] erro ao carregar dados:", error);
    return;
  }

  state.vagas = vagasRes.data || [];
  state.freelancers = freelasRes.data || [];
  state.views = viewsRes.error ? [] : viewsRes.data || [];

  renderStats();
  renderVagas();
  renderFreelancers();

  if (state.selectedId) {
    const vaga = findVaga(state.selectedId);
    if (vaga) renderDrawer(vaga);
    else closeDrawer();
  }
}

function findVaga(id) {
  return state.vagas.find((item) => item.id === id) || null;
}

function findFreelancer(id) {
  return state.freelancers.find((item) => item.id === id) || null;
}

/* ------------------------------------------------------------------ */
/* Estatísticas e listas                                               */
/* ------------------------------------------------------------------ */

function renderStats() {
  const abertas = state.vagas.filter((v) => v.status === "aberta").length;
  const andamento = state.vagas.filter((v) => v.status === "em_andamento").length;
  if (els.statAbertas) els.statAbertas.textContent = String(abertas);
  if (els.statAndamento) els.statAndamento.textContent = String(andamento);
  if (els.statFreelancers) els.statFreelancers.textContent = String(state.freelancers.length);
  if (els.statVisitas) els.statVisitas.textContent = String(state.views.length);
}

function renderVagas() {
  if (!els.vagasList) return;
  const list = state.filter === "todas"
    ? state.vagas
    : state.vagas.filter((vaga) => vaga.status === state.filter);

  if (!list.length) {
    els.vagasList.innerHTML = `
      <div class="pp-empty">
        <strong>Nenhuma vaga ${state.filter === "todas" ? "cadastrada" : `com status “${escapeHtml(statusLabel(state.filter))}”`}.</strong>
        Os pedidos enviados pelo formulário do site aparecem aqui.
      </div>`;
    return;
  }

  els.vagasList.innerHTML = list.map((vaga) => {
    const specialties = (vaga.especialidades_necessarias || [])
      .map((item) => `<span class="pp-reason">${escapeHtml(item)}</span>`)
      .join("");

    return `
      <div class="pp-list-item">
        <div class="main">
          <div class="title">${escapeHtml(vaga.nome_petshop)} · ${escapeHtml(vaga.cidade_bairro)}</div>
          <div class="meta">
            ${escapeHtml(vaga.nome_responsavel)} · ${escapeHtml(urgencyLabel(vaga))} · ${escapeHtml(vaga.pagamento_oferecido)}
          </div>
          <div class="pp-reasons">${specialties}</div>
        </div>
        <div class="actions">
          ${statusBadge(vaga.status)}
          <select class="pp-select" data-status-vaga="${vaga.id}" aria-label="Alterar status da vaga" style="padding:8px 10px;font-size:12.5px;width:auto">
            ${statusOptions(vaga.status)}
          </select>
          <button class="pp-btn pp-btn-sm" data-open-vaga="${vaga.id}">Ver compatíveis</button>
        </div>
      </div>`;
  }).join("");
}

function renderFreelancers() {
  if (!els.freelancersList) return;
  const term = normalizeText(state.search);
  const list = state.freelancers.filter((item) => {
    if (!term) return true;
    const haystack = normalizeText([
      item.nome, item.cidade_base, item.regioes_atendidas,
      ...(item.especialidades || []),
    ].join(" "));
    return haystack.includes(term);
  });

  if (!list.length) {
    els.freelancersList.innerHTML = `
      <div class="pp-empty">
        <strong>Nenhum freelancer encontrado.</strong>
        ${term ? "Tente buscar por outro nome, cidade ou especialidade." : "Os cadastros do formulário público aparecem aqui."}
      </div>`;
    return;
  }

  els.freelancersList.innerHTML = list.map((freela) => {
    const specialties = (freela.especialidades || [])
      .map((item) => `<span class="pp-reason">${escapeHtml(item)}</span>`)
      .join("");

    return `
      <div class="pp-list-item">
        <div class="main">
          <div class="title">${escapeHtml(freela.nome)} · ${escapeHtml(freela.cidade_base)}</div>
          <div class="meta">
            ${escapeHtml(freela.experiencia)} · ${escapeHtml((freela.dias_disponiveis || []).join(", "))} ·
            ${escapeHtml((freela.modelo_preferido || ""))}
            ${freela.pretensao_diaria ? ` · ${escapeHtml(freela.pretensao_diaria)}` : ""}
          </div>
          <div class="pp-reasons">${specialties}</div>
        </div>
        <div class="actions">
          <a class="pp-btn pp-btn-sm pp-btn-ghost" href="${waLink(freela.whatsapp, `Olá ${freela.nome}, tudo bem? Aqui é da Ponte Pet.`)}" target="_blank" rel="noopener">WhatsApp</a>
          <button class="pp-btn pp-btn-sm pp-btn-ghost" data-copy-freela="${freela.id}">Copiar resumo</button>
        </div>
      </div>`;
  }).join("");
}

function statusOptions(current) {
  return Object.entries(STATUS_LABELS).map(([value, label]) =>
    `<option value="${value}" ${value === current ? "selected" : ""}>${escapeHtml(label)}</option>`
  ).join("");
}

function urgencyLabel(vaga) {
  if (vaga.urgencia_data === "Data específica" && vaga.data_especifica) {
    return `Data específica · ${formatDateBR(vaga.data_especifica)}`;
  }
  return vaga.urgencia_data || "—";
}

/* ------------------------------------------------------------------ */
/* Atualização de status                                               */
/* ------------------------------------------------------------------ */

async function updateStatus(id, status) {
  const vaga = findVaga(id);
  if (!vaga || vaga.status === status) return;

  const previous = vaga.status;
  vaga.status = status;
  renderStats();
  renderVagas();
  if (state.selectedId === id) renderDrawer(vaga);

  const { error } = await supabase.from("vagas").update({ status }).eq("id", id);
  if (error) {
    vaga.status = previous;
    renderStats();
    renderVagas();
    if (state.selectedId === id) renderDrawer(vaga);
    toast(`Não foi possível alterar o status: ${error.message}`, "error", 6000);
    return;
  }

  toast(`Status atualizado para ${statusLabel(status)}.`, "success");
}

/* ------------------------------------------------------------------ */
/* Drawer da vaga                                                      */
/* ------------------------------------------------------------------ */

function openVaga(id) {
  const vaga = findVaga(id);
  if (!vaga) return;
  state.selectedId = id;
  state.showAllMatches = false;
  renderDrawer(vaga);
  els.drawer?.classList.add("show");
  els.backdrop?.classList.add("show");
  els.drawer?.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeDrawer() {
  state.selectedId = null;
  els.drawer?.classList.remove("show");
  els.backdrop?.classList.remove("show");
  els.drawer?.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function renderDrawer(vaga) {
  if (!vaga || !els.drawerBody) return;

  if (els.drawerTitle) els.drawerTitle.textContent = vaga.nome_petshop;
  if (els.drawerSubtitle) {
    els.drawerSubtitle.textContent = `${vaga.cidade_bairro} · ${urgencyLabel(vaga)} · ${formatDateTimeBR(vaga.created_at)}`;
  }

  const specialties = (vaga.especialidades_necessarias || [])
    .map((item) => `<span class="pp-reason">${escapeHtml(item)}</span>`)
    .join("");

  els.drawerBody.innerHTML = `
    <div class="pp-detail-grid">
      <div class="pp-detail"><div class="k">Responsável</div><div class="v">${escapeHtml(vaga.nome_responsavel)}</div></div>
      <div class="pp-detail"><div class="k">WhatsApp do banho e tosa</div><div class="v"><a href="${waLink(vaga.whatsapp, `Olá ${vaga.nome_responsavel}, aqui é da Ponte Pet sobre a vaga em ${vaga.cidade_bairro}.`)}" target="_blank" rel="noopener" style="color:var(--teal-dark);font-weight:700">${escapeHtml(vaga.whatsapp)}</a></div></div>
      <div class="pp-detail"><div class="k">Cidade / bairro</div><div class="v">${escapeHtml(vaga.cidade_bairro)}</div></div>
      <div class="pp-detail"><div class="k">Quando</div><div class="v">${escapeHtml(urgencyLabel(vaga))}</div></div>
      <div class="pp-detail"><div class="k">Material</div><div class="v">${escapeHtml(vaga.exige_material)}</div></div>
      <div class="pp-detail"><div class="k">Pagamento</div><div class="v">${escapeHtml(vaga.pagamento_oferecido)}</div></div>
      <div class="pp-detail pp-field-full" style="grid-column:1/-1"><div class="k">Especialidades necessárias</div><div class="pp-reasons">${specialties}</div></div>
      ${vaga.observacoes ? `<div class="pp-detail" style="grid-column:1/-1"><div class="k">Observações</div><div class="v" style="font-weight:400">${escapeHtml(vaga.observacoes)}</div></div>` : ""}
    </div>

    <div class="pp-row pp-mb-3">
      <div class="pp-field" style="min-width:190px">
        <label class="pp-label" for="drawer-status">Status da vaga</label>
        <select id="drawer-status" class="pp-select" data-drawer-status="${vaga.id}">
          ${statusOptions(vaga.status)}
        </select>
      </div>
      <div class="pp-spacer"></div>
      <button class="pp-btn pp-btn-sm pp-btn-ghost" data-drawer-refresh>Recalcular matches</button>
    </div>

    <div class="pp-divider pp-mb-3"></div>

    <div class="pp-panel-head" style="margin-bottom:12px">
      <div>
        <h2 style="font-size:18px">Freelancers compatíveis</h2>
        <p>Score por especialidades, cidade/região, material e disponibilidade.</p>
      </div>
    </div>
    <div id="matches-list"></div>`;

  const statusSelect = $("#drawer-status");
  if (statusSelect) statusSelect.value = vaga.status;

  renderMatches(vaga);
}

function renderMatches(vaga) {
  const holder = $("#matches-list");
  if (!holder || !vaga) return;

  const scored = state.freelancers
    .map((freela) => {
      const match = scoreFreelancer(vaga, freela);
      return { freela, match };
    })
    .filter(({ match }) => state.showAllMatches || match.overlap.length > 0)
    .sort((a, b) => {
      if (b.match.score !== a.match.score) return b.match.score - a.match.score;
      return a.freela.nome.localeCompare(b.freela.nome);
    });

  const controls = `
    <div class="pp-row pp-mb-2" style="justify-content:space-between">
      <label class="pp-check" style="font-size:12.5px">
        <input type="checkbox" id="match-show-all" ${state.showAllMatches ? "checked" : ""}>
        Mostrar também quem não tem especialidade em comum
      </label>
      <label class="pp-check" style="font-size:12.5px">
        <input type="checkbox" id="incluir-telefone" ${state.includePhone ? "checked" : ""}>
        Incluir telefone no resumo
      </label>
    </div>
    <p class="pp-small pp-mb-2">${scored.length} perfil(is) ${state.showAllMatches ? "no total" : "com pelo menos uma especialidade em comum"}.</p>`;

  if (!scored.length) {
    holder.innerHTML = `${controls}
      <div class="pp-empty">
        <strong>Nenhum freelancer compatível ainda.</strong>
        ${state.showAllMatches
          ? "Ainda não há freelancers cadastrados."
          : "Marque a opção acima para ver todos os perfis cadastrados ou aguarde novos cadastros."}
      </div>`;
    return;
  }

  holder.innerHTML = controls + scored.map(({ freela, match }) => {
    const waMessage = `Olá ${freela.nome}, tudo bem? Surgiu uma vaga de ${(vaga.especialidades_necessarias || []).join(", ")} em ${vaga.cidade_bairro} para ${urgencyLabel(vaga).replace("Data específica · ", "")}, pagando ${vaga.pagamento_oferecido}. Você tem disponibilidade?`;
    const reasons = match.reasons
      .map((reason) => `<span class="pp-reason">${escapeHtml(reason)}</span>`)
      .join("");
    const specialties = (freela.especialidades || [])
      .map((item) => `<span class="pp-reason">${escapeHtml(item)}</span>`)
      .join("");

    return `
      <div class="pp-card pp-mb-2" style="padding:18px">
        <div class="pp-row" style="justify-content:space-between;align-items:flex-start">
          <div>
            <div class="pp-row" style="gap:8px">
              <strong style="font-size:15.5px">${escapeHtml(freela.nome)}</strong>
              <span class="pp-badge ${matchClass(match.score)}">${match.score} · ${escapeHtml(matchLabel(match.score))}</span>
            </div>
            <div class="pp-small">${escapeHtml(freela.cidade_base)} · ${escapeHtml(freela.regioes_atendidas)}</div>
          </div>
          <div class="pp-score">${match.overlap.length}/${(vaga.especialidades_necessarias || []).length} esp.</div>
        </div>

        <div class="pp-reasons pp-mt-1">${reasons}${match.material.ok ? "" : `<span class="pp-reason" style="background:var(--danger-soft);color:var(--danger)">Sem material próprio</span>`}</div>

        <div class="pp-detail-grid pp-mt-2" style="gap:8px 16px">
          <div class="pp-detail"><div class="k">Experiência</div><div class="v">${escapeHtml(freela.experiencia)}</div></div>
          <div class="pp-detail"><div class="k">Disponibilidade</div><div class="v">${escapeHtml((freela.dias_disponiveis || []).join(", "))}</div></div>
          <div class="pp-detail"><div class="k">Material</div><div class="v">${escapeHtml((freela.material_proprio || []).join(", "))}</div></div>
          <div class="pp-detail"><div class="k">Modelo / pretensão</div><div class="v">${escapeHtml(freela.modelo_preferido)}${freela.pretensao_diaria ? ` · ${escapeHtml(freela.pretensao_diaria)}` : ""}</div></div>
          <div class="pp-detail"><div class="k">Especialidades</div><div class="pp-reasons">${specialties}</div></div>
          <div class="pp-detail"><div class="k">Instagram</div><div class="v">${freela.instagram_portfolio ? escapeHtml(freela.instagram_portfolio) : "—"}</div></div>
        </div>

        <div class="pp-inline-actions pp-mt-2">
          <a class="pp-btn pp-btn-sm" href="${waLink(freela.whatsapp, waMessage)}" target="_blank" rel="noopener">Chamar no WhatsApp</a>
          <button class="pp-btn pp-btn-sm pp-btn-ghost" data-copy-freela="${freela.id}">Copiar resumo para o Dono</button>
        </div>
      </div>`;
  }).join("");
}

/* ------------------------------------------------------------------ */
/* Copiar resumo                                                       */
/* ------------------------------------------------------------------ */

function summaryText(freela, includePhone) {
  const lines = [
    "*Freelancer — Ponte Pet*",
    `Nome: ${freela.nome}`,
    `Cidade base: ${freela.cidade_base}`,
    `Regiões atendidas: ${freela.regioes_atendidas}`,
    `Especialidades: ${(freela.especialidades || []).join(", ")}`,
    `Experiência: ${freela.experiencia}`,
    `Material: ${(freela.material_proprio || []).join(", ")}`,
    `Disponibilidade: ${(freela.dias_disponiveis || []).join(", ")}`,
    `Modelo: ${freela.modelo_preferido}`,
    freela.pretensao_diaria ? `Pretensão: ${freela.pretensao_diaria}` : "",
    freela.instagram_portfolio ? `Instagram: ${freela.instagram_portfolio}` : "",
    includePhone ? `WhatsApp: ${freela.whatsapp}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

async function copyFreelancerById(id, includePhone) {
  const freela = findFreelancer(id);
  if (!freela) return;
  const ok = await copyText(summaryText(freela, includePhone));
  toast(
    ok
      ? `Resumo copiado ${includePhone ? "com o telefone" : "sem o telefone"}.`
      : "Não foi possível copiar. Selecione o texto manualmente.",
    ok ? "success" : "error"
  );
}
