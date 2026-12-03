// EduTrack · Ideas del equipo estudiantil. Diseño e implementación: Nicolás Medina, exalumno del Colegio Nacional Bartolomé Mitre.
// https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com
"use strict";
const API = "/Edutrack/api";
const state = { user: null, csrf: "", status: {}, view: "dashboard", doc: null, dirty: false, filters: "" };
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = v => v === null || v === undefined ? "—" : new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(v);
const date = v => new Date(v * 1000).toLocaleString("es-AR");
const roleName = { owner: "Coordinación", reviewer: "Revisión", viewer: "Consulta" };
const kindName = { numeric: "Nota numérica", code: "Código literal", blank: "En blanco", unclear: "Por aclarar" };
const paths = {
  logo: '<path d="m3 8 9-5 9 5-9 5-9-5Zm4 3v6c3 3 7 3 10 0v-6M21 8v9"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  documents: '<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h8M8 16h6"/>',
  grades: '<path d="M3 20h18M6 16V9m6 7V3m6 13v-5"/>',
  assistant: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z"/>',
  audit: '<path d="M12 3 3 6v6c0 5 9 9 9 9s9-4 9-9V6l-9-3Zm-4 9 3 3 5-6"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.documents}</svg>`;
const pill = (text, type = "") => `<span class="pill ${type}">${esc(text)}</span>`;
const empty = (title, text, name = "documents") => `<div class="empty">${icon(name)}<h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;

async function api(path, options = {}) {
  const headers = { "X-CSRF-Token": state.csrf, ...options.headers };
  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(API + path, { ...options, headers, credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "/login") { state.user = null; loginView(); }
    let detail = data.detail;
    if (typeof detail === "object") detail = [detail.message, ...(detail.problems || []).slice(0, 5)].filter(Boolean).join("\n");
    throw new Error(detail || "No se pudo completar la acción. Reintente.");
  }
  return data;
}

function toast(text) {
  $("#toast").textContent = text;
  $("#toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 6500);
}

async function run(button, fn) {
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); }
  finally { if (button?.isConnected) button.disabled = false; }
}

function modal(html) { $("#modal-content").innerHTML = html; $("#modal").showModal(); }
$("#close-modal").addEventListener("click", () => $("#modal").close());

function loginView(error = "") {
  $("#app").innerHTML = `<div class="login"><section class="login-intro"><div class="brand">${icon("logo")} EduTrack</div><div><div class="eyebrow">Cada trayectoria cuenta</div><h1>Aprender, compartir<br>y crecer juntos.</h1><p>Un espacio para conocer los avances, resolver dudas y acompañar cada paso. Explorá la demo y descubrí todo lo que podemos construir juntos.</p><div class="steps"><div class="step"><b>1</b> Explorá ejemplos y descubrí los avances</div><div class="step"><b>2</b> Revisá y compartí una mirada más clara</div><div class="step"><b>3</b> Encontrá el próximo paso para acompañar</div></div></div><footer><p>Una prueba abierta para aprender juntos</p></footer></section><main id="main" class="login-form" tabindex="-1"><div><div class="eyebrow">Tu espacio de trabajo</div><h2>Bienvenido a EduTrack</h2><p class="muted">Entrá a la demo sin contraseña o ingresá al espacio de tu equipo.</p>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}${!state.status.database_configured ? '<div class="note warn">La aplicación está preparada. Falta conectar la base privada y crear la primera cuenta desde la configuración de Render.</div>' : ""}<a class="button demo-entry" href="/Edutrack/demo/">Explorar la demo · datos simulados →</a><form id="login"><label>Usuario<input name="username" autocomplete="username" required maxlength="80"></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" required maxlength="200"></label><button type="submit" ${!state.status.database_configured ? "disabled" : ""}>Ingresar al espacio</button></form><div class="note">Para los documentos privados necesitás tu cuenta del equipo. Si querés conocer EduTrack, la demo está abierta para todos.</div></div></main></div>`;
  $("#login").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), async () => {
    const r = await api("/login", { method: "POST", body: Object.fromEntries(new FormData(e.target)) });
    state.user = r.user; state.csrf = r.csrf; await navigate("dashboard");
  }); });
}

function shell(view) {
  const menus = [["dashboard", "Vista general"], ["documents", "Documentos"], ["grades", "Registros verificados"], ["assistant", "Lumi · Asistente"], ["audit", "Historial"], ["settings", "Configuración"]]
    .filter(([id]) => !(["audit", "settings"].includes(id) && state.user.role !== "owner") && !(id === "documents" && state.user.role === "viewer"));
  $("#app").innerHTML = `<div class="layout"><aside class="sidebar"><div class="brand">${icon("logo")} EduTrack</div><div class="tagline">Acompañar con información</div><nav aria-label="Principal">${menus.map(([id, label]) => `<button data-view="${id}" class="${id === view ? "active" : ""}" ${id === view ? 'aria-current="page"' : ""}>${icon(id)}${label}</button>`).join("")}</nav>${pill("PRUEBA INSTITUCIONAL")}<footer><strong>${esc(state.user.name)}</strong>${esc(roleName[state.user.role])}<br><button class="ghost" id="password-button">Cambiar contraseña</button><br><button class="ghost" id="logout">Cerrar sesión</button></footer></aside><div class="content"><header class="topbar"><span class="crumb">Espacio institucional / ${esc(menus.find(m => m[0] === view)?.[1] || "Revisión")}</span><div class="topright">${pill(state.status.ai_ready ? "IA disponible" : "Modo manual", state.status.ai_ready ? "" : "gray")}<small>${esc(state.user.name)}</small><span class="avatar" aria-label="Cuenta">${esc(state.user.name.slice(0, 1))}</span><button id="mobile-logout" class="ghost" aria-label="Cerrar sesión">Salir</button></div></header><main id="main" tabindex="-1"><p class="loading">Cargando información…</p></main></div></div>`;
  $$('[data-view]').forEach(b => b.addEventListener("click", () => navigate(b.dataset.view)));
  [$("#logout"), $("#mobile-logout")].forEach(b => b.addEventListener("click", () => run(b, async () => {
    if (state.dirty && !confirm("Hay cambios sin guardar. ¿Cerrar sesión?")) return;
    await api("/logout", { method: "POST" }); state.user = null; state.csrf = ""; state.dirty = false; loginView();
  })));
  $("#password-button").addEventListener("click", () => {
    modal('<h2>Cambiar contraseña</h2><form id="password-form"><label>Contraseña actual<input name="current" type="password" autocomplete="current-password" required></label><label>Nueva contraseña (14 caracteres o más)<input name="new" type="password" minlength="14" maxlength="200" autocomplete="new-password" required></label><button>Guardar y cerrar sesiones</button></form>');
    $("#password-form").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), async () => {
      await api("/password", { method: "POST", body: Object.fromEntries(new FormData(e.target)) });
      $("#modal").close(); state.user = null; state.csrf = ""; state.dirty = false; loginView(); toast("Contraseña actualizada. Ingresá nuevamente.");
    }); });
  });
}

async function navigate(view, id) {
  if (state.dirty && !confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) return;
  state.dirty = false; state.view = view; shell(view);
  try {
    const routes = { dashboard, documents, grades, assistant, auditView, settings };
    if (view === "review") await review(id);
    else if (view === "audit") await auditView();
    else await (routes[view] || dashboard)();
    $("#main")?.focus();
  } catch (e) { if (state.user) $("#main").innerHTML = `<div class="panel"><h1>No se pudo cargar</h1><p class="error">${esc(e.message)}</p><button id="reload-view">Reintentar</button></div>`;
    $("#reload-view")?.addEventListener("click", () => navigate(view, id)); }
}

const heading = (eyebrow, title, text, actions = "") => `<div class="heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${text}</p></div><div class="actions">${actions}</div></div>`;
const metric = (label, value, hint) => `<div class="metric"><small>${label}</small><strong>${fmt(value)}</strong><span class="hint">${hint}</span></div>`;
const filters = (search = false) => `<form class="filters" id="filters"><label>Año lectivo<input name="year" type="number" min="2000" max="2100" placeholder="Todos"></label><label>Curso<input name="course" placeholder="Todos"></label><label>División<input name="division" placeholder="Todas"></label><label>Materia<input name="subject" placeholder="Todas"></label>${search ? '<label>Estudiante<input name="search" placeholder="Buscar nombre"></label>' : ""}<button>Aplicar</button><button type="reset" class="secondary">Limpiar</button></form>`;
function bindFilters(fn) {
  const f = $("#filters");
  for (const [k, v] of new URLSearchParams(state.filters)) if (f.elements[k]) f.elements[k].value = v;
  f.addEventListener("submit", e => { e.preventDefault(); state.filters = new URLSearchParams([...new FormData(f)].filter(([, v]) => v)).toString(); run($("button", f), fn); });
  f.addEventListener("reset", () => { state.filters = ""; setTimeout(() => run(null, fn)); });
}

function changesTable(changes) {
  if (!changes.length) return empty("Todavía no hay períodos comparables", "Necesitás dos trimestres consecutivos de la misma materia, año y curso.", "grades");
  return `<div class="table-wrap"><table><thead><tr><th>Estudiante / materia</th><th>Períodos</th><th>Notas</th><th>Variación</th></tr></thead><tbody>${changes.slice(0, 50).map(c => `<tr><td>${esc(c.student_name)}<small>${esc(c.subject)} · ${esc(c.course)} ${esc(c.division)}</small></td><td>T${c.from_term} → T${c.to_term}</td><td>${fmt(c.previous)} → ${fmt(c.current)}</td><td>${pill((c.delta > 0 ? "+" : "") + fmt(c.delta), c.delta < 0 ? "warn" : "")}</td></tr>`).join("")}</tbody></table></div><small>Se muestran hasta 50 comparaciones; el CSV incluye todos los registros filtrados.</small>`;
}

async function dashboard() {
  const d = await api("/dashboard?" + state.filters);
  $("#main").innerHTML = heading("Datos revisados, decisiones humanas", "Una mirada a las trayectorias", "La información aprobada de tu equipo, en un solo lugar.", '<button class="secondary" id="print">Imprimir / PDF</button>') +
    `<section class="panel hero"><div><div class="eyebrow">El próximo paso</div><h2>${d.pending ? `${d.pending} documento${d.pending === 1 ? " espera" : "s esperan"} una revisión.` : "Todo empieza con una buena lectura."}</h2><p>Conservá el original, aclará las dudas y confirmá cada dato antes de incorporarlo al seguimiento.</p>${state.user.role !== "viewer" ? '<button id="go-documents">Abrir documentos →</button>' : ""}</div><div class="steps"><div class="step"><b>1</b> Cargar planillas o un CSV</div><div class="step"><b>2</b> Revisar y aprobar los datos</div><div class="step"><b>3</b> Explorar registros e informes</div></div></section>` + filters() +
    `<div class="metrics">${metric("Estudiantes registrados", d.students, "Dentro de los filtros elegidos")}${metric("Registros verificados", d.records, `${d.numeric_records} notas numéricas`)}${metric("Promedio de notas numéricas", d.mean, "No incluye blancos ni códigos")}${metric("Documentos pendientes", d.pending, "En todo el espacio institucional")}</div><div class="columns"><section class="panel"><div class="panel-head"><h2>Comparación entre trimestres</h2>${pill("Misma materia", "gray")}</div>${changesTable(d.changes)}</section><section class="panel"><div class="panel-head"><h2>Notas por materia</h2>${pill("Promedio", "gray")}</div>${d.subjects.length ? d.subjects.map(s => `<div class="barrow"><span>${esc(s.subject)}<br><small>${s.count} registros</small></span><div class="bar"><span data-width="${s.mean * 10}"></span></div><b>${fmt(s.mean)}</b></div>`).join("") : empty("Sin notas aprobadas", "Las notas aparecerán después de revisar una planilla.", "grades")}<div class="note">${esc(d.coverage_note)}</div><small>${d.blank_records} blancos · ${d.code_records} códigos sin interpretación numérica.</small></section></div>`;
  $$('[data-width]').forEach(el => el.style.width = el.dataset.width + "%");
  $("#print").addEventListener("click", () => window.print());
  $("#go-documents")?.addEventListener("click", () => navigate("documents"));
  bindFilters(dashboard);
}

async function documents() {
  const docs = await api("/documents");
  $("#main").innerHTML = heading("Del original al registro", "Documentos", "Cargá, transcribí y revisá. La aprobación siempre la realiza una persona.", `<a class="button secondary" href="${API}/template.csv">Plantilla CSV ↓</a>`) +
    `<section class="panel"><form id="upload" class="upload"><div><h3>Cargar planillas</h3><small>JPEG, PNG, CSV o ZIP. Hasta 4 MB por archivo y 20 MB por carga. Los originales se guardan de forma privada.</small></div><label>Seleccioná el archivo<input name="file" type="file" accept=".jpeg,.jpg,.png,.csv,.zip" required></label><div class="actions"><button>Cargar documentos</button><small>Los duplicados exactos se reconocen por su contenido.</small></div></form></section><section class="panel"><div class="panel-head"><h2>Bandeja de revisión</h2>${pill(`${docs.length} documentos`, "gray")}</div>${docs.length ? `<div class="table-wrap"><table><thead><tr><th>Documento</th><th>Cargado</th><th>Filas</th><th>Estado</th><th>Acción</th></tr></thead><tbody>${docs.map(d => `<tr><td>${esc(d.filename)}<small>${esc(d.source || "Carga individual")} · ${fmt(d.size / 1024)} KB</small></td><td>${date(d.created_at)}</td><td>${d.row_count}</td><td>${pill(d.status === "approved" ? "Aprobado" : "Por revisar", d.status === "approved" ? "" : "warn")}</td><td><button class="secondary" data-doc="${d.id}">${d.status === "approved" ? "Ver documento" : "Revisar"}</button></td></tr>`).join("")}</tbody></table></div>` : empty("Tu bandeja está lista", "Cargá un archivo para iniciar la revisión.")}</section>`;
  $$('[data-doc]').forEach(b => b.addEventListener("click", () => navigate("review", b.dataset.doc)));
  $("#upload").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), async () => {
    const result = await api("/documents", { method: "POST", body: new FormData(e.target) });
    toast(`${result.created.length} nuevos documentos. ${result.duplicates} duplicados omitidos.`); await documents();
  }); });
}

const blankRow = () => ({ student_key: "", student_name: "", year: null, course: "", division: "", subject: "", term: null, kind: "unclear", raw_value: "", notes: "", checked: false });
function field(label, key, value, extra = "", type = "text") { return `<label ${extra}>${label}<input data-field="${key}" type="${type}" value="${esc(value)}" ${type === "number" ? `min="${key === "term" ? 1 : 2000}" max="${key === "term" ? 3 : 2100}"` : "maxlength=\"500\""}></label>`; }
function renderRows() {
  const approved = state.doc.status === "approved";
  $("#rows").innerHTML = state.doc.draft.rows.map((r, i) => `<fieldset class="rowcard ${r.checked ? "checked" : ""}" data-row="${i}" ${approved ? "disabled" : ""}><legend>Registro ${i + 1}</legend><div class="panel-head"><label class="check"><input type="checkbox" data-field="checked" ${r.checked ? "checked" : ""}>Verificado con el original</label>${!approved ? `<button class="ghost" type="button" data-remove="${i}" aria-label="Quitar registro ${i + 1}">Quitar</button>` : ""}</div><div class="grid">${field("Legajo / identificador estable", "student_key", r.student_key)}${field("Nombre del estudiante", "student_name", r.student_name, 'class="wide"')}${field("Año lectivo", "year", r.year, "", "number")}${field("Curso", "course", r.course)}${field("División", "division", r.division)}${field("Materia", "subject", r.subject, 'class="wide"')}${field("Trimestre (1–3)", "term", r.term, "", "number")}<label>Tipo de dato<select data-field="kind">${Object.entries(kindName).map(([v, label]) => `<option value="${v}" ${r.kind === v ? "selected" : ""}>${label}</option>`).join("")}</select></label>${field("Valor literal", "raw_value", r.raw_value, 'class="wide"')}${field("Dudas / observaciones", "notes", r.notes, 'class="wide"')}</div></fieldset>`).join("") || empty("Todavía no hay transcripción", "Agregá una fila manualmente o usá la extracción con IA cuando esté activada.");
  $$("[data-row] input,[data-row] select").forEach(el => el.addEventListener("input", () => {
    const card = el.closest("[data-row]"), row = state.doc.draft.rows[Number(card.dataset.row)], key = el.dataset.field;
    row[key] = key === "checked" ? el.checked : ["year", "term"].includes(key) ? (el.value ? Number(el.value) : null) : el.value;
    if (key !== "checked") { row.checked = false; $('[data-field="checked"]', card).checked = false; }
    card.classList.toggle("checked", row.checked); state.dirty = true; progress();
  }));
  $$('[data-remove]').forEach(b => b.addEventListener("click", () => {
    if (!confirm("¿Quitar esta fila del borrador? El original se conserva.")) return;
    state.doc.draft.rows.splice(Number(b.dataset.remove), 1); state.dirty = true; renderRows();
  }));
  progress();
}
function progress() { if ($("#progress")) $("#progress").textContent = `${state.doc.draft.rows.filter(r => r.checked).length} de ${state.doc.draft.rows.length} filas verificadas${state.dirty ? " · cambios sin guardar" : " · guardado"}`; }
async function saveDraft() {
  const result = await api(`/documents/${state.doc.id}/draft`, { method: "PUT", body: { version: state.doc.version, draft: state.doc.draft } });
  state.doc = { ...state.doc, ...result }; state.dirty = false; progress(); return result;
}

async function review(id) {
  state.doc = await api("/documents/" + id);
  const d = state.doc, approved = d.status === "approved";
  $("#main").innerHTML = heading("Revisión de documentos", esc(d.filename), esc(d.source || "Carga individual"), '<button id="back" class="secondary">← Documentos</button>') +
    `<div class="review-layout"><section class="panel original"><div class="panel-head"><h2>Original</h2>${pill(approved ? "Aprobado" : "Borrador", approved ? "" : "warn")}</div>${d.mime.startsWith("image/") ? `<div class="actions no-print"><button class="secondary" id="rotate">Girar ↻</button><button class="secondary" id="zoom">Ampliar</button><a class="button" href="${API}/documents/${d.id}/original" target="_blank" rel="noopener">Abrir original</a></div><div class="image-frame" id="image-frame"><img src="${API}/documents/${d.id}/original" alt="Planilla original para verificar la transcripción"></div>` : `<div class="note">Original CSV. Revisá las filas importadas antes de aprobarlas.</div><a class="button" href="${API}/documents/${d.id}/original" target="_blank" rel="noopener">Abrir CSV original</a>`}<details><summary>Identidad del archivo</summary><small>SHA-256</small><pre>${esc(d.sha256)}</pre></details><div class="note">Año, curso o división desconocidos deben aclararse. No adivines una nota ilegible. MB/B/EXC son códigos literales hasta que la escuela defina su significado.</div>${!approved ? `<button id="extract" ${!state.status.ai_ready || d.draft.rows.length || d.mime === "text/csv" ? "disabled" : ""}>Transcribir con IA</button><small class="muted">${!state.status.ai_ready ? "La ayuda con IA no está disponible ahora. Podés continuar manualmente." : "La imagen se envía a Groq. El resultado siempre requiere revisión."}</small>${d.job ? `<div class="note">Extracción: ${esc(d.job.status)} · ${d.job.attempts}/3 intentos${d.job.error ? `<br>${esc(d.job.error)}` : ""}</div>` : ""}` : ""}</section><section><div class="panel"><div class="panel-head"><h2>Transcripción</h2><span id="progress" class="progress"></span></div>${!approved ? `<details><summary>Completar datos comunes</summary><form id="common" class="filters"><label>Año<input name="year" type="number" min="2000" max="2100"></label><label>Curso<input name="course" maxlength="40"></label><label>División<input name="division" maxlength="40"></label><button class="secondary">Aplicar a filas</button></form><small>Solo aplica campos completados. Vuelve a pedir revisión de las filas.</small></details>` : '<p class="note">La transcripción aprobada conserva su versión original. Las correcciones posteriores se realizan en Registros verificados y quedan en el historial.</p>'}<label>Observaciones del documento<textarea id="doc-notes" maxlength="2000" ${approved ? "disabled" : ""}>${esc(d.draft.notes)}</textarea></label></div><div id="rows"></div>${!approved ? '<div class="review-actions"><button id="add-row" class="secondary">+ Agregar fila</button><button id="save" class="secondary">Guardar borrador</button><button id="approve">Revisar y aprobar</button></div>' : ""}</section></div>`;
  renderRows();
  $("#back").addEventListener("click", () => navigate("documents"));
  let rotation = 0;
  $("#rotate")?.addEventListener("click", () => { const f = $("#image-frame"); f.classList.remove("r90", "r180", "r270"); rotation = (rotation + 90) % 360; if (rotation) f.classList.add("r" + rotation); });
  $("#zoom")?.addEventListener("click", () => $("#image-frame").classList.toggle("zoom"));
  if (approved) return;
  $("#doc-notes").addEventListener("input", e => { state.doc.draft.notes = e.target.value; state.dirty = true; progress(); });
  $("#add-row").addEventListener("click", () => { state.doc.draft.rows.push(blankRow()); state.dirty = true; renderRows(); });
  $("#common").addEventListener("submit", e => { e.preventDefault();
    for (const [key, value] of new FormData(e.target)) if (value) for (const row of state.doc.draft.rows) { row[key] = key === "year" ? Number(value) : value; row.checked = false; }
    state.dirty = true; renderRows();
  });
  $("#save").addEventListener("click", e => run(e.target, async () => { await saveDraft(); toast("Borrador guardado. Todavía no forma parte de los informes."); }));
  $("#approve").addEventListener("click", e => run(e.target, async () => {
    if (state.dirty) await saveDraft();
    const latest = await api(`/documents/${id}`);
    if (latest.version !== state.doc.version) throw new Error("Otra persona modificó el borrador. Recargá y revisá esa versión antes de aprobar.");
    if (latest.problems.length) { modal(`<h2>Falta revisar</h2><p>Estos puntos deben resolverse antes de aprobar.</p><ol class="issues">${latest.problems.map(p => `<li>${esc(p)}</li>`).join("")}</ol>`); return; }
    if (!confirm(`Confirmo que revisé las ${latest.row_count} filas con el original. ¿Incorporarlas a los registros verificados?`)) return;
    await api(`/documents/${id}/approve`, { method: "POST", body: { version: latest.version, confirmed: true } });
    toast("Documento aprobado. Los registros ya están disponibles en los informes."); await review(id);
  }));
  $("#extract").addEventListener("click", e => run(e.target, async () => {
    if (state.dirty) await saveDraft();
    toast("Extracción en curso. Puede tardar hasta 80 segundos.");
    await api(`/documents/${id}/extract`, { method: "POST" }); await review(id);
    toast("Borrador creado. Revisá todas las filas con el original.");
  }));
}

async function grades() {
  const rows = await api("/grades?" + state.filters);
  $("#main").innerHTML = heading("Evidencia disponible", "Registros verificados", "Notas y códigos aprobados, con acceso al documento de origen.", `<a class="button secondary" href="${API}/export.csv?${esc(state.filters)}">Descargar CSV ↓</a><button id="print" class="secondary">Imprimir / PDF</button>`) + filters(true) +
    `<section class="panel"><div class="panel-head"><h2>${rows.length} registros</h2>${pill("Revisión humana")}</div>${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Estudiante</th><th>Curso / año</th><th>Materia</th><th>Trimestre</th><th>Valor</th><th>Origen</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.student_name)}<small>${esc(r.student_key)}</small></td><td>${esc(r.course)} ${esc(r.division)}<small>${r.year}</small></td><td>${esc(r.subject)}</td><td>T${r.term}</td><td class="num">${r.kind === "blank" ? "En blanco" : esc(r.raw_value)}<small>${esc(kindName[r.kind])} · v${r.version}</small></td><td>${state.user.role !== "viewer" ? `<button class="ghost" data-doc="${r.document_id}">Documento</button>` : "Verificado"}${state.user.role === "owner" ? `<button class="ghost" data-correct="${r.id}">Corregir</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : empty("No hay registros para estos filtros", "Las filas aparecen después de la aprobación de un documento.", "grades")}<div class="note">Los códigos no equivalen a notas numéricas. Los blancos no son ceros. El CSV conserva el identificador del registro y del documento para verificar su origen.</div></section>`;
  bindFilters(grades); $("#print").addEventListener("click", () => window.print());
  $$('[data-doc]').forEach(b => b.addEventListener("click", () => navigate("review", b.dataset.doc)));
  $$('[data-correct]').forEach(b => b.addEventListener("click", () => {
    const r = rows.find(x => x.id === b.dataset.correct);
    modal(`<h2>Corregir registro verificado</h2><p>${esc(r.student_name)} · ${esc(r.subject)} · T${r.term}</p><p>Valor actual: <strong>${esc(r.raw_value || "En blanco")}</strong></p><form id="correction"><label>Tipo<select name="kind">${Object.entries(kindName).filter(([v]) => v !== "unclear").map(([v, t]) => `<option value="${v}" ${v === r.kind ? "selected" : ""}>${t}</option>`).join("")}</select></label><label>Valor corregido<input name="raw_value" value="${esc(r.raw_value)}" maxlength="120"></label><label>Motivo (mínimo 10 caracteres)<textarea name="reason" minlength="10" maxlength="500" required></textarea></label><button>Guardar corrección con historial</button></form>`);
    $("#correction").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), async () => {
      await api(`/grades/${r.id}`, { method: "PATCH", body: { ...Object.fromEntries(new FormData(e.target)), version: r.version } });
      $("#modal").close(); await grades(); toast("Corrección guardada con el valor anterior y su motivo.");
    }); });
  }));
}

async function assistant() {
  $("#main").innerHTML = heading("Información para acompañar", "Asistente de EduTrack", "Consultá evidencia verificada y prepará un borrador para tu equipo.") +
    `<section class="panel"><h2>¿Por dónde empezamos?</h2><p class="muted">Estas consultas funcionan sin una clave de IA.</p><div class="assistant-grid"><button data-ask="summary">Resumen del espacio<small>Recuentos y cobertura real de los datos.</small></button><button data-ask="changes">Comparar trimestres<small>Variaciones en la misma materia.</small></button>${state.user.role !== "viewer" ? '<button data-ask="pending">Revisión pendiente<small>Documentos y datos por completar.</small></button>' : ""}</div><div class="divider"><h3>Explicación con IA ${pill(state.status.ai_ready ? "Groq disponible" : "Pendiente de configuración", "gray")}</h3><form id="ask-ai" class="stack"><label>¿Qué querés explicar con los datos agregados?<textarea name="question" maxlength="1200" placeholder="Prepará un resumen breve de la cobertura y qué falta revisar." ${!state.status.ai_ready ? "disabled" : ""}></textarea></label><div class="actions"><button ${!state.status.ai_ready ? "disabled" : ""}>Preparar borrador</button><small>Usá preguntas generales; no incluyas nombres ni DNI.</small></div></form></div><div class="note">El asistente no cambia notas ni envía comunicaciones. Los informes usan registros aprobados; no diagnostican ni predicen abandono.</div></section><section id="answer" class="panel">${empty("Tu consulta, con contexto", "Elegí una de las consultas para ver los datos disponibles.", "assistant")}</section>`;
  async function ask(action, question) {
    const r = await api("/assistant", { method: "POST", body: { action, ...(question ? { question } : {}) } });
    $("#answer").innerHTML = `<div class="panel-head"><h2>${r.mode === "ai_draft" ? "Borrador generado con IA" : "Resultado verificado"}</h2><button class="secondary" id="print-answer">Imprimir / PDF</button></div><div class="report-text">${esc(r.text)}</div>${r.coverage_note ? `<div class="note">${esc(r.coverage_note)}</div>` : ""}${action === "changes" ? changesTable(r.evidence) : action === "pending" ? r.evidence.map(d => `<div class="divider"><h3>${esc(d.filename)}</h3><ul class="issues">${d.problems.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join("")}</ul><button class="secondary" data-open="${d.id}">Revisar</button></div>`).join("") : `<details><summary>Ver datos que sustentan la respuesta</summary><pre>${esc(JSON.stringify(r.evidence, null, 2))}</pre></details>`}`;
    $("#print-answer").addEventListener("click", () => window.print());
    $$('[data-open]').forEach(b => b.addEventListener("click", () => navigate("review", b.dataset.open)));
  }
  $$('[data-ask]').forEach(b => b.addEventListener("click", () => run(b, () => ask(b.dataset.ask))));
  $("#ask-ai").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), () => ask("explain", new FormData(e.target).get("question"))); });
}

async function auditView() {
  const events = await api("/audit");
  const labels = { login: "Inicio de sesión", document_uploaded: "Original guardado", draft_saved: "Borrador guardado", document_approved: "Documento aprobado", grade_corrected: "Nota corregida", csv_exported: "CSV exportado", user_created: "Cuenta creada", user_updated: "Cuenta actualizada", password_changed: "Contraseña cambiada", ai_draft_created: "Transcripción con IA", ai_summary_requested: "Resumen con IA" };
  $("#main").innerHTML = heading("Trazabilidad", "Historial de actividad", "Últimos 300 eventos. Las correcciones conservan el valor anterior y su motivo.") + `<section class="panel"><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Responsable</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>${events.map(e => `<tr><td>${date(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(labels[e.action] || e.action)}</td><td><details><summary>Ver evidencia</summary><pre>${esc(JSON.stringify({ target: e.target, ...e.details }, null, 2))}</pre></details></td></tr>`).join("")}</tbody></table></div></section>`;
}

async function settings() {
  const [s, users] = await Promise.all([api("/settings"), api("/users")]);
  $("#main").innerHTML = heading("El espacio de tu equipo", "Configuración", "Administrá las cuentas y consultá el estado de tu espacio.") +
    `<div class="columns"><section class="panel"><div class="panel-head"><h2>Servicios conectados</h2>${pill("Prueba gratuita")}</div><table><tbody><tr><td>Base de datos</td><td>${pill("Conectada")}</td></tr><tr><td>Originales</td><td>${esc(s.storage)}</td></tr><tr><td>Conexión de IA</td><td>${pill(s.key_configured ? "Configurada" : "Pendiente", "gray")}</td></tr><tr><td>Privacidad de IA</td><td>${pill(s.privacy_confirmed ? "Confirmada" : "Pendiente", "gray")}</td></tr><tr><td>Funciones de IA</td><td>${pill(s.ai_ready ? "Activas" : "Desactivadas", "gray")}</td></tr></tbody></table><div class="note">La IA admite una solicitud por minuto y hasta ${s.ai_daily_limit} al día en este piloto. Al llegar al límite, se detiene. No hay un proveedor pago de respaldo.</div><small>${s.documents}/${s.document_limit} documentos · ${fmt(s.bytes_used / 1024 / 1024)}/${fmt(s.bytes_limit / 1024 / 1024)} MB de originales.</small></section><section class="panel"><h2>Cómo funciona esta prueba</h2><p>Todo el equipo autorizado trabaja en una única institución. Coordinación administra cuentas y corrige registros; revisión carga y aprueba; consulta accede a notas e informes.</p><div class="note warn">Render Free puede tardar en despertar. Supabase Free puede pausar el proyecto por inactividad. Conservá una copia privada de los originales y exportá las notas aprobadas.</div><p>Este espacio privado trabaja con registros trimestrales. Podés probar asistencia, entregas y mensajes internos con datos simulados en la <a href="/Edutrack/demo/">demostración pública</a>. No se envían comunicaciones externas.</p></section></div><section class="panel"><div class="panel-head"><h2>Cuentas del equipo</h2><button id="add-user">+ Crear cuenta</button></div><div class="table-wrap"><table><thead><tr><th>Persona</th><th>Permiso</th><th>Estado</th><th>Acción</th></tr></thead><tbody>${users.map(u => `<tr><td>${esc(u.name)}<small>${esc(u.username)}</small></td><td>${roleName[u.role]}</td><td>${pill(u.active ? "Activa" : "Desactivada", u.active ? "" : "gray")}</td><td>${u.role !== "owner" ? `<button class="ghost" data-toggle="${u.id}">${u.active ? "Desactivar" : "Activar"}</button>` : ""}<button class="ghost" data-reset="${u.id}">Restablecer contraseña</button></td></tr>`).join("")}</tbody></table></div></section>`;
  $("#add-user").addEventListener("click", () => {
    modal('<h2>Crear cuenta del equipo</h2><form id="user-form"><label>Nombre<input name="name" required maxlength="120"></label><label>Usuario (sin espacios)<input name="username" required minlength="3" maxlength="80" pattern="[a-zA-Z0-9_.-]+"></label><label>Permiso<select name="role"><option value="reviewer">Revisión: carga, revisa y aprueba</option><option value="viewer">Consulta: notas e informes</option><option value="owner">Coordinación: administración completa</option></select></label><label>Contraseña inicial (14 caracteres o más)<input name="password" type="password" autocomplete="new-password" minlength="14" maxlength="200" required></label><button>Crear cuenta</button></form>');
    $("#user-form").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), async () => {
      await api("/users", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); $("#modal").close(); await settings(); toast("Cuenta creada. Compartí su acceso por un canal privado.");
    }); });
  });
  $$('[data-toggle]').forEach(b => b.addEventListener("click", () => run(b, async () => {
    const u = users.find(u => u.id === b.dataset.toggle);
    if (!confirm(`${u.active ? "Desactivar" : "Activar"} la cuenta de ${u.name}? Las sesiones anteriores se cerrarán.`)) return;
    await api(`/users/${u.id}`, { method: "PATCH", body: { active: !u.active } }); await settings();
  })));
  $$('[data-reset]').forEach(b => b.addEventListener("click", () => {
    modal('<h2>Restablecer contraseña</h2><form id="reset-form"><label>Nueva contraseña<input name="password" type="password" autocomplete="new-password" minlength="14" maxlength="200" required></label><button>Guardar y cerrar sesiones</button></form>');
    $("#reset-form").addEventListener("submit", e => { e.preventDefault(); run($("button", e.target), async () => {
      await api(`/users/${b.dataset.reset}`, { method: "PATCH", body: Object.fromEntries(new FormData(e.target)) });
      $("#modal").close(); toast("Contraseña actualizada. Las sesiones anteriores fueron revocadas.");
    }); });
  }));
}

addEventListener("beforeunload", e => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });
(async () => {
  try {
    state.status = await api("/status");
    if (state.status.database_configured) {
      try { const r = await api("/me"); state.user = r.user; state.csrf = r.csrf; } catch { /* Login screen handles expired sessions. */ }
    }
    if (state.user) await navigate("dashboard"); else loginView();
  } catch (e) { loginView(e.message); }
})();
