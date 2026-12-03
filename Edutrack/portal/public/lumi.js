/* Equipo EduTrack: Alison Cardozo, Daniel Medina, Rocío Monteros, Iara Toledo, Joan Toledo y Amy Zapata.
 * Diseño de IA, seguridad, comportamiento y web e implementación: Nicolás Medina.
 * https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com */
function lumiFormat(text, title = "") {
  function inline(value) {
    const parts = [], pattern = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|`[^`\n]+`)/g;
    let offset = 0;
    for (const match of value.matchAll(pattern)) {
      if (match.index > offset) parts.push({tag: "text", text: value.slice(offset, match.index)});
      const token = match[0], bold = token.startsWith("**") || token.startsWith("__");
      parts.push({tag: bold ? "strong" : token.startsWith("`") ? "code" : "em", text: token.slice(bold ? 2 : 1, bold ? -2 : -1)});
      offset = match.index + token.length;
    }
    if (offset < value.length) parts.push({tag: "text", text: value.slice(offset)});
    return parts;
  }
  const blocks = String(text).replace(/\r\n?/g, "\n").replace(/^```[^\n]*$/gm, "").trim().split(/\n\s*\n/);
  const plain = value => value.replace(/^#{1,6}\s+/, "").replace(/\*\*|__/g, "").trim().toLocaleLowerCase();
  if (blocks.length > 1 && title && plain(blocks[0]) === plain(title)) blocks.shift();
  return blocks.filter(Boolean).map(block => {
    const lines = block.split("\n"), ordered = lines.every(line => /^\s*\d+[.)]\s+/.test(line));
    const unordered = lines.every(line => /^\s*[-*•]\s+/.test(line));
    return ordered || unordered
      ? {tag: ordered ? "ol" : "ul", lines: lines.map(line => inline(line.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "")))}
      : {tag: "p", lines: [inline(block.replace(/^#{1,6}\s+/gm, ""))]};
  });
}
if (typeof module !== "undefined" && module.exports) module.exports = {lumiFormat};
(() => {
  "use strict";
  if (typeof document === "undefined") return;
  const base = new URL(".", document.currentScript.src);
  const teamURL = new URL(base.pathname.endsWith("/assets/") ? "../demo/equipo/" : "equipo/", base);
  const style = document.createElement("link");
  style.rel = "stylesheet"; style.href = new URL("lumi.css?v=20261111-chat", base); document.head.append(style);
  const footer = document.createElement("footer"); footer.className = "creator-credit";
  footer.innerHTML = '<span><strong>EduTrack · Un proyecto compartido</strong><br>Colegio Nacional Bartolomé Mitre · <a class="team-credit">Conocé al equipo</a></span><span>Ideas del equipo estudiantil · Diseño e implementación: <strong>Nicolás Medina</strong><br><a href="https://www.linkedin.com/in/nmedina777/" target="_blank" rel="noopener noreferrer">LinkedIn</a> · <a href="mailto:nikcyberintel@gmail.com">nikcyberintel@gmail.com</a></span>';
  footer.querySelector(".team-credit").href = teamURL;
  document.body.append(footer);
  const avatarURL = new URL("lumi-avatar.png", base);
  const launcher = document.createElement("button"); launcher.className = "lumi-launch"; launcher.type = "button";
  launcher.innerHTML = '<span class="lumi-launch-portrait"><img alt="" width="48" height="48"></span><span><strong>Lumi</strong><small>¿Te ayudo?</small></span><span class="lumi-launch-star" aria-hidden="true">✦</span>';
  launcher.querySelector("img").src = avatarURL;
  launcher.setAttribute("aria-haspopup", "dialog"); launcher.setAttribute("aria-controls", "lumi-dialog");
  const panel = document.createElement("dialog"); panel.className = "lumi-panel"; panel.id = "lumi-dialog"; panel.setAttribute("aria-labelledby", "lumi-title");
  panel.innerHTML = `<header><span class="lumi-header-portrait"><img alt="" width="66" height="66"></span><div><h2 id="lumi-title">Hola, soy Lumi ✦</h2><p>Un espacio para aprender y charlar</p></div><button type="button" class="lumi-close" aria-label="Cerrar Lumi">×</button></header>
    <div class="lumi-tabs" role="tablist" aria-label="Elegí cómo conversar"><button id="lumi-tab-chat" type="button" role="tab" aria-selected="true" aria-controls="lumi-chat-view">Chateá conmigo</button><button id="lumi-tab-guide" type="button" role="tab" aria-selected="false" aria-controls="lumi-guide-view" tabindex="-1">Guía de EduTrack</button></div>
    <section id="lumi-chat-view" class="lumi-chat-view" role="tabpanel" aria-labelledby="lumi-tab-chat">
      <div class="lumi-chat-log" role="log" aria-label="Conversación con Lumi" aria-live="polite" aria-relevant="additions text"></div>
      <div class="lumi-chat-suggestions" aria-label="Ideas para conversar"><button type="button">Chateá conmigo</button><button type="button">Ayudame a estudiar</button><button type="button">¿Qué puedo hacer en EduTrack?</button></div>
      <form class="lumi-chat-form"><label for="lumi-message">¿Qué tenés en mente?</label><div class="lumi-composer"><textarea id="lumi-message" rows="2" maxlength="1200" placeholder="Escribime una pregunta o contame de qué querés charlar…" aria-describedby="lumi-chat-privacy"></textarea><button class="lumi-send" type="submit">Enviar</button></div><div class="lumi-chat-tools"><small class="lumi-chat-status" role="status">A tu ritmo 🌿</small><button class="lumi-chat-clear" type="button">Borrar charla</button></div></form>
      <small id="lumi-chat-privacy" class="lumi-chat-privacy">Al enviar, tu mensaje y los últimos mensajes de esta charla se comparten con Groq. Evitá datos personales o contraseñas. EduTrack no guarda la charla: se borra al recargar. No accedo a registros escolares.</small>
    </section>
    <section id="lumi-guide-view" class="lumi-guide-view" role="tabpanel" aria-labelledby="lumi-tab-guide" hidden><form class="lumi-search"><label for="lumi-question">Busquemos un tema</label><div><input id="lumi-question" maxlength="300" autocomplete="off" placeholder="Asistencia, historia del colegio, equipo…"><button type="submit">Buscar</button></div></form><div class="lumi-categories" role="group" aria-label="Categorías de ayuda"></div><div class="lumi-topics" aria-label="Temas de ayuda"></div><section aria-live="polite" class="lumi-answer"><h3>Un paso a la vez</h3><div class="lumi-answer-text lumi-rich"><p>Elegí un tema y lo vemos juntos. Te ayudo a explorar la demo, conocer al equipo y descubrir la historia del colegio.</p></div><ul class="lumi-sources" aria-label="Fuentes y enlaces" hidden></ul></section><div class="lumi-actions"><button type="button" class="lumi-ai">Contámelo de otra forma</button><small class="lumi-mode">Guía disponible sin IA</small></div><small class="lumi-privacy">En esta guía, la IA recibe solo el tema elegido. Tu búsqueda y los registros escolares no se envían.</small></section>`;
  panel.querySelector(".lumi-header-portrait img").src = avatarURL;
  document.body.append(launcher, panel);
  let topics = {}, selected = "start", busy = false, loading;
  const cacheKey = "edutrack:lumi:2026-11-11-chat";
  let cachedAnswers = {}, retryAt = 0;
  try { cachedAnswers = JSON.parse(sessionStorage.getItem(cacheKey) || "{}"); } catch { /* Optional cache. */ }
  if (!cachedAnswers || typeof cachedAnswers !== "object" || Array.isArray(cachedAnswers)) cachedAnswers = {};
  const aiButton = panel.querySelector(".lumi-ai");
  const norm = value => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const origin = location.hostname === "edutrack-test.onrender.com" || location.hostname === "127.0.0.1" ? location.origin : "https://edutrack-test.onrender.com";
  function renderText(target, text, title = "") {
    target.replaceChildren();
    for (const block of lumiFormat(text, title)) {
      const element = document.createElement(block.tag);
      for (const line of block.lines) {
        const row = block.tag === "p" ? element : document.createElement("li");
        for (const part of line) {
          if (part.tag === "text") row.append(document.createTextNode(part.text));
          else { const node = document.createElement(part.tag); node.textContent = part.text; row.append(node); }
        }
        if (row !== element) element.append(row);
      }
      target.append(element);
    }
  }
  function answer(title, text, mode = "Guía de EduTrack", sources = []) {
    panel.querySelector(".lumi-answer h3").textContent = title;
    renderText(panel.querySelector(".lumi-answer-text"), text, title);
    panel.querySelector(".lumi-mode").textContent = mode;
    const links = panel.querySelector(".lumi-sources"); links.replaceChildren(); links.hidden = !sources.length;
    for (const source of sources) {
      const url = source.url === "team" ? teamURL : new URL(source.url);
      if (url.protocol !== "https:" && url.origin !== location.origin) continue;
      const li = document.createElement("li"), a = document.createElement("a");
      a.href = url; a.textContent = source.label;
      if (url.origin !== location.origin) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
      li.append(a); links.append(li);
    }
  }
  function select(key) {
    selected = key; const item = topics[key];
    answer(item.title, item.text, "Guía de EduTrack · respuesta local", item.sources);
    panel.querySelectorAll(".lumi-topics button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.topic === key)));
    aiButton.disabled = busy;
  }
  function category(group) {
    panel.querySelectorAll(".lumi-categories button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.group === group)));
    const list = panel.querySelector(".lumi-topics"); list.replaceChildren();
    for (const [key, item] of Object.entries(topics).filter(([, item]) => (item.group || "demo") === group)) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = item.title; button.dataset.topic = key;
      button.setAttribute("aria-pressed", String(selected === key)); button.addEventListener("click", () => select(key)); list.append(button);
    }
  }
  async function load() {
    if (Object.keys(topics).length) return;
    if (loading) return loading;
    loading = (async () => {
      const r = await fetch(new URL("guide.json", base)); if (!r.ok) throw new Error("No pudimos abrir la guía. Recargá la página para volver a intentar."); topics = await r.json();
      for (const [key, label] of [["demo", "Explorar EduTrack"], ["school", "El colegio"], ["team", "El equipo"]]) {
        const button = document.createElement("button"); button.type = "button"; button.textContent = label; button.dataset.group = key;
        button.addEventListener("click", () => category(key)); panel.querySelector(".lumi-categories").append(button);
      }
      category("demo");
    })();
    try { await loading; } finally { loading = null; }
  }
  async function open() {
    if (!panel.open) panel.showModal();
    panel.querySelector(".lumi-close").focus();
    try { await load(); } catch (e) { answer("Guía temporalmente no disponible", e.message); }
  }
  launcher.addEventListener("click", open);
  document.querySelectorAll("[data-open-lumi]").forEach(button => button.addEventListener("click", open));
  panel.querySelector(".lumi-close").addEventListener("click", () => panel.close());
  panel.querySelector(".lumi-search").addEventListener("submit", async e => {
    e.preventDefault();
    try {
      await load(); const words = norm(panel.querySelector("input").value).split(/[^a-z0-9]+/).filter(Boolean);
      const scored = Object.entries(topics).map(([key, item]) => [key, norm(item.keywords).split(" ").filter(word => words.includes(word)).length * (key === "school" ? 0.25 : 1)]).sort((a,b) => b[1]-a[1]);
      if (!scored[0]?.[1]) {
        selected = null; aiButton.disabled = true;
        answer("Busquemos juntos", "Todavía no tengo una respuesta verificada para esa consulta. Elegí un tema de EduTrack, del equipo o de la historia del colegio. Para horarios, inscripciones o autoridades actuales, consultá directamente a la institución.", "Guía local · consulta sin información verificada");
        panel.querySelectorAll(".lumi-topics button").forEach(b => b.setAttribute("aria-pressed", "false"));
        return;
      }
      const key = scored[0][0]; category(topics[key].group || "demo"); select(key);
    } catch (e) { answer("Intentemos de nuevo", e.message); }
  });
  aiButton.addEventListener("click", async () => {
    if (busy || !selected) return;
    const requested = selected; busy = true; aiButton.disabled = true;
    try {
      await load();
      const item = topics[requested], signature = JSON.stringify(item);
      const cached = cachedAnswers[requested];
      if (cached?.signature === signature && cached.expires > Date.now() && typeof cached.text === "string" && cached.text.trim()) {
        if (selected === requested) answer(item.title, cached.text, "Explicación con IA guardada · consultá también las fuentes", item.sources);
        return;
      }
      if (Date.now() < retryAt) {
        if (selected === requested) answer(item.title, item.text, "Guía disponible · podés volver a probar la IA en un momento", item.sources);
        return;
      }
      if (selected === requested) answer(item.title, item.text, "Guía disponible · preparando otra explicación con IA…", item.sources);
      const r = await fetch(origin + "/Edutrack/api/guide", {method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic:requested}),signal:AbortSignal.timeout(45000)});
      if (!r.ok) throw new Error("Guía local disponible"); const result = await r.json();
      if (result.topic !== requested || typeof result.text !== "string" || !result.text.trim()) throw new Error("Respuesta incompleta");
      if (result.mode === "ai_guide") {
        const seconds = Math.min(604800, Math.max(0, Number(result.cache_seconds) || 86400));
        cachedAnswers[requested] = {signature, text: result.text, expires: Date.now() + seconds * 1000};
        try { sessionStorage.setItem(cacheKey, JSON.stringify(cachedAnswers)); } catch { /* Guide works without storage. */ }
        if (selected === requested) answer(item.title, result.text, result.cached ? "Explicación con IA guardada · consultá también las fuentes" : "Explicación con IA · consultá también las fuentes", item.sources);
      } else {
        retryAt = Date.now() + Math.min(86400, Math.max(10, Number(result.retry_after) || 60)) * 1000;
        const mode = {busy: "Guía disponible · la IA está atendiendo otra consulta", limit: "Guía disponible · alcanzamos el límite temporal de IA", provider_unavailable: "Guía disponible · el servicio de IA no respondió"}[result.reason] || "Guía disponible · la IA no está disponible ahora";
        if (selected === requested) answer(item.title, item.text, mode, item.sources);
      }
    } catch {
      retryAt = Date.now() + 60000;
      if (selected === requested) answer(topics[requested]?.title || "Empezar", topics[requested]?.text || "Elegí un tema de la guía.", "Guía local · podés seguir explorando", topics[requested]?.sources);
    } finally { busy = false; aiButton.disabled = !selected; }
  });

  const chatLog = panel.querySelector(".lumi-chat-log"), input = panel.querySelector("#lumi-message");
  const send = panel.querySelector(".lumi-send"), chatStatus = panel.querySelector(".lumi-chat-status");
  let chatHistory = [], chatBusy = false, chatEpoch = 0, chatController, chatRetryAt = 0;
  function scrollChat() { chatLog.scrollTop = chatLog.scrollHeight; }
  function bubble(role, text) {
    const article = document.createElement("article"); article.className = "lumi-message lumi-message-" + role;
    const label = document.createElement("strong"); label.className = "lumi-message-label"; label.textContent = role === "user" ? "Vos" : "Lumi";
    const body = document.createElement("div"); body.className = "lumi-rich";
    if (role === "user") body.textContent = text; else renderText(body, text);
    article.append(label, body); chatLog.append(article); scrollChat(); return {article, body};
  }
  function resetChat() {
    chatEpoch++; chatController?.abort(); chatBusy = false; send.disabled = false; input.disabled = false;
    chatHistory = []; chatLog.replaceChildren(); input.value = "";
    bubble("assistant", "¡Hola! Soy Lumi 😊 Podemos charlar un rato, pensar una tarea o explorar EduTrack. ¿Qué tenés en mente?");
    panel.querySelector(".lumi-chat-suggestions").hidden = false;
    chatStatus.textContent = "A tu ritmo 🌿";
  }
  async function sendChat(value, previousReply = null) {
    const text = value.trim().slice(0, 1200);
    if (!text || chatBusy) return;
    const epoch = chatEpoch; chatBusy = true; send.disabled = true; input.disabled = true;
    panel.querySelector(".lumi-chat-suggestions").hidden = true;
    if (!previousReply) { bubble("user", text); input.value = ""; }
    const reply = previousReply || bubble("assistant", "Te leo…");
    reply.article.querySelector(".lumi-retry")?.remove(); renderText(reply.body, "Te leo…");
    chatStatus.textContent = "Lumi está preparando su respuesta…";
    const messages = [...chatHistory.slice(-4), {role: "user", content: text}].map(m => ({role: m.role, content: m.content.slice(0, 1200)}));
    try {
      if (Date.now() < chatRetryAt) throw new Error("cooldown");
      const controller = new AbortController(); chatController = controller;
      const timeout = setTimeout(() => controller.abort(), 45000);
      let result;
      try {
        const response = await fetch(origin + "/Edutrack/api/chat", {method: "POST", credentials: "omit", headers: {"Content-Type": "application/json"}, body: JSON.stringify({messages}), signal: controller.signal});
        if (!response.ok) throw new Error("unavailable"); result = await response.json();
      } finally { clearTimeout(timeout); }
      if (epoch !== chatEpoch) return;
      if (typeof result.text !== "string" || !result.text.trim()) throw new Error("empty");
      if (result.mode !== "ai_chat") {
        chatRetryAt = Date.now() + Math.min(86400, Math.max(5, Number(result.retry_after) || 60)) * 1000;
        throw new Error(result.reason || "unavailable");
      }
      renderText(reply.body, result.text);
      chatHistory.push({role: "user", content: text}, {role: "assistant", content: result.text});
      chatHistory = chatHistory.slice(-4);
      chatStatus.textContent = "Respuesta con IA · seguimos cuando quieras";
    } catch (error) {
      if (epoch !== chatEpoch) return;
      if (Date.now() >= chatRetryAt) chatRetryAt = Date.now() + 10000;
      const message = error.message === "limit" ? "Por ahora alcanzamos el límite de mensajes con IA. Tu pregunta sigue acá. Podemos volver a intentarlo más tarde o explorar la guía de EduTrack. 🌿" : "Ahora no pude conectar con la IA. Tu mensaje sigue acá, así que podemos reintentarlo en un momento. La guía de EduTrack también está disponible. 🌿";
      renderText(reply.body, message); chatStatus.textContent = "Aviso local · la IA no respondió";
      const retry = document.createElement("button"); retry.type = "button"; retry.className = "lumi-retry"; retry.textContent = "Volver a intentar";
      retry.addEventListener("click", () => sendChat(text, reply)); reply.article.append(retry);
    } finally {
      if (epoch === chatEpoch) { chatBusy = false; send.disabled = false; input.disabled = false; scrollChat(); }
    }
  }
  panel.querySelector(".lumi-chat-form").addEventListener("submit", event => { event.preventDefault(); sendChat(input.value); });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); sendChat(input.value); }
  });
  panel.querySelectorAll(".lumi-chat-suggestions button").forEach(button => button.addEventListener("click", () => sendChat(button.textContent)));
  panel.querySelector(".lumi-chat-clear").addEventListener("click", () => { resetChat(); input.focus(); });
  const tabs = [...panel.querySelectorAll(".lumi-tabs button")];
  function showTab(index) {
    tabs.forEach((tab, i) => { tab.setAttribute("aria-selected", String(i === index)); tab.tabIndex = i === index ? 0 : -1; });
    panel.querySelector("#lumi-chat-view").hidden = index !== 0;
    panel.querySelector("#lumi-guide-view").hidden = index !== 1;
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => showTab(index));
    tab.addEventListener("keydown", event => {
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        event.preventDefault(); const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
        showTab(next); tabs[next].focus();
      }
    });
  });
  resetChat();
})();
