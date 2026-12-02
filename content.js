// TransWord · mira qué texto seleccionás y muestra la traducción en un
// panel fijo en una esquina, sin tapar lo que estás leyendo.

(() => {
  if (window.__transword) return;
  window.__transword = true;

  const MAX_CHARS = 200;
  const NEAR = 400; // letras que se leen a cada lado para armar la oración
  const WORD = /^\p{L}[\p{L}'’-]*$/u;
  // Letras que no son latinas (japonés, etc.): ahí sirve mostrar la lectura.
  // eslint-disable-next-line no-control-regex -- el rango arranca en U+0000 a propósito
  const NON_LATIN = /[^\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F]/;
  // Donde se escribe: TransWord nunca lee lo que hay ahí.
  const FIELD = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
  const SELECT_KEYS = new Set([
    "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown",
  ]);
  const IN_FRAME = window !== window.top;
  const FRAME = Math.random().toString(36).slice(2); // para distinguir los marcos de una página
  const ERRORS = {
    limit: "El traductor está limitando los pedidos. Probá de nuevo en unos minutos.",
    offline: "No hay conexión. Revisá tu internet.",
    down: "El traductor no responde. Probá de nuevo en un rato.",
    reload: "Recargá la página para volver a usar TransWord.",
  };

  const cfg = {
    enabled: true,
    corner: "br",
    minimal: false,
    from: "auto",
    to: "es",
    glossary: "all", // "all", "sites" (solo en glossarySites) u "off"
    glossarySites: [],
  };

  let host = null;
  let ui = null;
  let current = null; // lo que muestra el panel ahora
  let requestId = 0;
  let downInField = false;
  let keySelecting = false;

  chrome.storage.local.get(cfg, (saved) => {
    Object.assign(cfg, saved);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    let langChanged = false;
    let glossaryChanged = false;
    for (const key of Object.keys(changes)) {
      if (!(key in cfg) || changes[key].newValue === undefined) continue;
      cfg[key] = changes[key].newValue;
      if (key === "from" || key === "to") langChanged = true;
      if (key === "glossary" || key === "glossarySites") glossaryChanged = true;
    }
    if (!cfg.enabled) {
      hide();
    } else if (current && host && !host.hidden) {
      if (glossaryChanged) current.term = findTerm(current.text, current.context);
      if (langChanged) lookup(current.text, current.context);
      else {
        paint();
        askBase();
      }
    }
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg) return;
    // Otro marco de esta página abrió su panel: este se cierra.
    if (msg.type === "tw-shown" && msg.frame !== FRAME) hide();
    // El menú de la extensión pregunta en qué sitio estás.
    if (msg.type === "tw-site" && !IN_FRAME) sendResponse(location.hostname);
  });

  document.addEventListener(
    "mousedown",
    (e) => {
      downInField = inField(e);
    },
    true
  );
  document.addEventListener("mouseup", onMouseUp, true);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") hide();
      else if (e.shiftKey && SELECT_KEYS.has(e.key)) keySelecting = true;
    },
    true
  );
  // Selección con el teclado (Shift + flechas): se lee al soltar Shift.
  document.addEventListener(
    "keyup",
    (e) => {
      if (e.key !== "Shift" || !keySelecting) return;
      keySelecting = false;
      if (cfg.enabled && !inField(e)) readSelection();
    },
    true
  );

  function onMouseUp(e) {
    if (!cfg.enabled) return;
    if (host && e.composedPath().includes(host)) return; // clic en el panel
    // Nunca leer lo que escribís en formularios: ni si el clic empezó en un
    // campo ni si terminó en uno.
    const field = downInField || inField(e);
    downInField = false;
    if (field) return;
    // Esperar un instante: el navegador actualiza la selección después del clic.
    setTimeout(readSelection, 10);
  }

  function readSelection() {
    // Un marco diminuto (publicidad, botones): el panel no entraría.
    if (IN_FRAME && (window.innerWidth < 240 || window.innerHeight < 120)) return;
    const selection = window.getSelection();
    if (!selection || touchesField(selection)) return;
    const text = String(selection).replace(/\s+/g, " ").trim();
    if (!text) {
      hide();
      return;
    }
    if (text.length > MAX_CHARS || !/\p{L}/u.test(text)) return;
    let context = null;
    try {
      context = contextOf(selection);
    } catch {}
    // La misma palabra en otra oración se traduce de nuevo: puede cambiar.
    const shown = current && host && !host.hidden;
    if (shown && text === current.text && sameContext(context, current.context)) return;
    lookup(text, context);
  }

  function sameContext(a, b) {
    if (!a || !b) return !a && !b;
    return a.before === b.before && a.after === b.after;
  }

  // ¿El evento pasó dentro de un campo donde se escribe?
  function inField(e) {
    return e.composedPath().some((node) => node instanceof Element && node.matches(FIELD));
  }

  function isField(node) {
    const element = node && (node.nodeType === 1 ? node : node.parentElement);
    return !!(element && element.closest(FIELD));
  }

  // ¿La selección está dentro de un campo, o pasa por encima de uno?
  function touchesField(selection) {
    if (document.designMode === "on") return true;
    if (isField(selection.anchorNode) || isField(selection.focusNode)) return true;

    let pageText = false; // hay texto de la página realmente seleccionado
    for (let i = 0; i < selection.rangeCount; i++) {
      const range = selection.getRangeAt(i);
      if (range.collapsed) continue;
      pageText = true;
      const top = range.commonAncestorContainer;
      if (isField(top)) return true;
      if (top.nodeType !== 1) continue;
      for (const field of top.querySelectorAll(FIELD)) {
        if (range.intersectsNode(field)) return true;
      }
    }
    if (pageText) return false;

    // Chrome informa como selección lo que marcás dentro de una caja de texto
    // aunque en la página no haya nada seleccionado.
    let active = document.activeElement;
    while (active && active.shadowRoot && active.shadowRoot.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return isField(active);
  }

  const BLOCK =
    "p, li, td, th, dd, dt, h1, h2, h3, h4, h5, h6, blockquote, figcaption, caption, summary, label, article, section, div, body";

  // La oración donde está lo que seleccionaste, para traducir con contexto.
  // Devuelve { before, after } o null si no hay una frase alrededor.
  function contextOf(selection) {
    if (!selection || !selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    if (range.collapsed) return null; // la selección no está en el texto de la página
    const selected = range.toString();
    if (selected.trim().length > 60) return null; // ya es una frase

    const node = range.startContainer;
    const startEl = node.nodeType === 1 ? node : node.parentElement;
    if (!startEl || startEl.closest("pre, code, kbd, samp")) return null; // código: no es una frase
    const block = startEl.closest(BLOCK);
    if (!block || !block.contains(range.endContainer)) return null;

    return globalThis.TW_SENTENCE(
      textNear(block, range.startContainer, range.startOffset, -1),
      selected,
      textNear(block, range.endContainer, range.endOffset, 1)
    );
  }

  // Hasta NEAR letras del bloque antes (dir = -1) o después (dir = 1) de un
  // punto. Camina solo los textos cercanos: en páginas enormes, leer el bloque
  // entero en cada selección es lento.
  function textNear(block, node, offset, dir) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let out = "";
    if (node.nodeType === 3) {
      out = dir < 0 ? node.data.slice(Math.max(0, offset - NEAR), offset) : node.data.slice(offset, offset + NEAR);
      walker.currentNode = node;
    } else {
      // El punto está entre dos hijos de un elemento.
      let at = node.childNodes[offset];
      if (!at) {
        // Después del último hijo: seguir desde el final de lo que contiene.
        at = node;
        while (at.lastChild) at = at.lastChild;
        if (at.nodeType === 3 && dir < 0) out = at.data.slice(-NEAR);
      } else if (at.nodeType === 3 && dir > 0) {
        out = at.data.slice(0, NEAR);
      } else if (dir > 0 && at.previousSibling) {
        // Hacia adelante hay que incluir lo que contiene "at": se arranca
        // desde el final de lo anterior.
        at = at.previousSibling;
        while (at.lastChild) at = at.lastChild;
      } else if (dir > 0) {
        at = node; // "at" es el primer hijo: desde el padre, lo siguiente es "at"
      }
      walker.currentNode = at;
    }
    while (out.length < NEAR && (dir < 0 ? walker.previousNode() : walker.nextNode())) {
      const data = walker.currentNode.data;
      out = dir < 0 ? data + out : out + data;
    }
    return dir < 0 ? out.slice(-NEAR) : out.slice(0, NEAR);
  }

  // El glosario de hacking, si está prendido para este sitio.
  function findTerm(text, context) {
    const find = globalThis.TW_FIND_TERM;
    if (!find || cfg.glossary === "off") return null;
    if (cfg.glossary === "sites" && !siteHosts().some(inSites)) return null;
    return find(text, context);
  }

  function inSites(hostname) {
    const name = String(hostname).toLowerCase();
    return (cfg.glossarySites || []).some((site) => name === site || name.endsWith("." + site));
  }

  // El sitio de este marco y, si está embebido, el de la página que lo contiene.
  function siteHosts() {
    const hosts = [location.hostname];
    if (!IN_FRAME) return hosts;
    try {
      hosts.push(window.top.location.hostname);
    } catch {
      const origins = location.ancestorOrigins; // otro sitio: solo Chrome lo dice
      try {
        if (origins && origins.length) hosts.push(new URL(origins[origins.length - 1]).hostname);
      } catch {}
    }
    return hosts;
  }

  function send(msg) {
    try {
      return Promise.resolve(chrome.runtime.sendMessage(msg));
    } catch (err) {
      return Promise.reject(err); // la extensión se actualizó: hay que recargar
    }
  }

  function lookup(text, context) {
    const id = ++requestId;
    const state = {
      text,
      context,
      term: findTerm(text, context),
      loading: true,
      error: "",
      result: null,
      sentence: null,
      base: null,
      baseAsked: false,
    };
    current = state;
    paint();

    // Con marcos embebidos, que quede un solo panel abierto en la página.
    if (IN_FRAME || window.frames.length) send({ type: "tw-shown", frame: FRAME }).catch(() => {});

    // Aparte: la frase traducida, que llega un poco después.
    if (context) {
      send({ type: "tw-context", text, context, from: cfg.from, to: cfg.to }).then(
        (res) => {
          if (id !== requestId || !res) return;
          state.sentence = res.sentence;
          if (res.word) state.result = res.word;
          if (state.result) paint();
        },
        () => {}
      );
    }

    send({ type: "tw-translate", text, context, from: cfg.from, to: cfg.to }).then(
      (res) => {
        if (id !== requestId) return; // ya seleccionaste otra cosa
        state.loading = false;
        if (!res || res.error) {
          if (!state.result) state.error = ERRORS[res && res.code] || ERRORS.down;
        } else if (!state.result) state.result = res; // la frase pudo corregir el idioma antes
        paint();
      },
      () => {
        if (id !== requestId) return;
        state.loading = false;
        state.error = ERRORS.reload;
        paint();
      }
    );
    askBase();
  }

  // Aparte, sin frenar la traducción: ¿es un verbo conjugado?
  // En modo minimalista no se pregunta porque no se muestra.
  function askBase() {
    const state = current;
    const id = requestId;
    if (!state || state.baseAsked || cfg.minimal || !WORD.test(state.text)) return;
    state.baseAsked = true;
    send({ type: "tw-base", text: state.text, context: state.context, from: cfg.from, to: cfg.to }).then(
      (res) => {
        if (id !== requestId || !res) return;
        state.base = res;
        paint();
      },
      () => {}
    );
  }

  function hide() {
    requestId++;
    current = null;
    if (host) host.hidden = true;
  }

  function setMinimal(value) {
    cfg.minimal = value;
    try {
      chrome.storage.local.set({ minimal: value });
    } catch {}
    paint();
    askBase();
  }

  function copy() {
    if (!current || !current.result || !navigator.clipboard) return;
    navigator.clipboard.writeText(current.result.translation).then(
      () => {
        setIcon(ui.copy, ICON.check);
        setTimeout(() => setIcon(ui.copy, ICON.copy), 1200);
      },
      () => {}
    );
  }

  function build() {
    // Etiqueta propia: las reglas del sitio para "div" no la alcanzan. Y cerrada:
    // la página no puede leer lo que muestra el panel.
    host = document.createElement("transword-panel");
    const root = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = CSS;

    const panel = el("div", "panel");
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Traducción de TransWord");

    const head = el("div", "head");
    const langs = el("span", "langs");
    const actions = el("div", "actions");
    const copyBtn = button("copy", ICON.copy, "Copiar traducción", copy);
    const minBtn = button("min", ICON.minimize, "Solo la traducción", () => setMinimal(true));
    const closeBtn = button("close", ICON.close, "Cerrar (Esc)", hide);
    actions.append(copyBtn, minBtn, closeBtn);
    const id = el("div", "id");
    id.append(logo(), langs);
    head.append(id, actions);

    const source = el("div", "source");
    const word = el("span", "word");
    const reading = el("span", "reading");
    source.append(word, reading);

    const row = el("div", "row");
    const main = el("div", "main");
    // Los lectores de pantalla anuncian la traducción cuando llega.
    main.setAttribute("role", "status");
    main.setAttribute("aria-live", "polite");
    main.setAttribute("aria-atomic", "true");
    const expandBtn = button("expand", ICON.expand, "Ver todo", () => setMinimal(false));
    row.append(main, expandBtn);

    const mainReading = el("div", "reading to");
    const note = el("div", "note");
    const term = el("div", "term");
    const base = el("div", "base");
    const sentence = el("div", "sentence");
    const alts = el("div", "alts");

    panel.append(head, source, row, mainReading, note, term, base, sentence, alts);
    root.append(style, panel);

    ui = { panel, langs, copy: copyBtn, word, reading, main, mainReading, note, term, base, sentence, alts };
    // Colgado de <html>, no de <body>: así no lo mueven los estilos del cuerpo.
    document.documentElement.appendChild(host);
  }

  function paint() {
    if (!current) return;
    if (!host || !host.isConnected) build();
    const { text, loading, error, result, base, term, sentence: sent } = current;

    host.dataset.corner = cfg.corner;
    host.toggleAttribute("data-minimal", cfg.minimal);
    host.hidden = false;
    ui.panel.classList.toggle("minimal", cfg.minimal);

    ui.word.textContent = text;
    ui.reading.textContent = "";
    ui.mainReading.textContent = "";
    ui.langs.textContent = "";
    ui.note.textContent = "";
    ui.term.replaceChildren();
    ui.base.replaceChildren();
    ui.sentence.replaceChildren();
    ui.alts.replaceChildren();
    ui.main.className = "main";
    ui.copy.hidden = !result || !navigator.clipboard;

    // Término de hacking: se muestra al instante, sin esperar la traducción.
    if (term) {
      const label = el("div", "label");
      const kind = term.amb ? "Posible término de hacking · " : "Término de hacking · ";
      label.append(el("span", "", kind), el("b", "", term.t));
      ui.term.append(label, el("div", "def", term.d));
    }

    ui.main.setAttribute("aria-busy", String(loading));
    if (loading) {
      ui.main.textContent = "";
      ui.main.classList.add("loading");
      return;
    }
    if (error) {
      ui.main.textContent = error;
      ui.main.classList.add("error");
      return;
    }

    // Con frase alrededor, lo principal es cómo se traduce ahí.
    const inSentence = sent && sent.word;
    const shown = inSentence || result.translation;
    ui.main.textContent = shown;
    if (shown.length > 60) ui.main.classList.add("long");
    if (inSentence && inSentence.toLowerCase() !== result.translation.toLowerCase()) {
      ui.note.textContent = "en esta frase · suelta: " + result.translation;
    }
    ui.langs.textContent = `${String(result.lang).toUpperCase()} → ${String(result.to).toUpperCase()}`;
    // Google no respondió y tradujo el servicio de respaldo, que traduce peor.
    if (result.source && result.source !== "Google") ui.langs.textContent += " · " + result.source;

    if (result.reading && NON_LATIN.test(text)) ui.reading.textContent = result.reading;
    if (!inSentence && result.readingTo && NON_LATIN.test(result.translation)) {
      ui.mainReading.textContent = result.readingTo;
    }

    // Verbo conjugado: mostrar también la forma normal ("pasado de go → ir").
    if (base) {
      const from = el("div", "from");
      from.append(el("span", "tense", base.label + " de "), el("span", "lemma", base.word));
      ui.base.append(from, el("div", "basetr", base.translation));
    }

    // La frase traducida, con la palabra resaltada.
    if (sent && (sent.before + sent.after).trim()) {
      const line = el("div", "line");
      line.append(sent.before);
      if (sent.word) line.append(el("mark", "", sent.word));
      line.append(sent.after);
      ui.sentence.append(el("div", "label", "Frase"), line);
    }

    // Con un término de hacking seguro ("reverse shell"), los significados de
    // diccionario confunden más de lo que ayudan. Si la palabra también es de
    // todos los días ("root", "scan"), se muestran igual.
    const same = result.translation.toLowerCase();
    for (const alt of term && !term.amb ? [] : result.alternatives || []) {
      // No repetir una fila que solo dice lo mismo que la traducción principal.
      if (alt.terms.every((t) => t.toLowerCase() === same)) continue;
      // Con verbo conjugado, la fila "verbo" repite lo que ya dice la forma normal.
      if (base && alt.verb) continue;
      const line = el("div", "alt");
      line.append(el("span", "pos", alt.pos), el("span", "terms", alt.terms.join(" · ")));
      ui.alts.append(line);
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(name, path, title, onClick) {
    const node = el("button", "btn " + name);
    node.type = "button";
    node.title = title;
    node.setAttribute("aria-label", title);
    setIcon(node, path);
    node.addEventListener("click", onClick);
    return node;
  }

  function setIcon(node, path) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const shape = document.createElementNS(NS, "path");
    shape.setAttribute("d", path);
    svg.append(shape);
    node.replaceChildren(svg);
  }

  // El logo: una "T" seleccionada, como una palabra resaltada.
  function logo() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 128 128");
    svg.setAttribute("class", "logo");
    svg.setAttribute("aria-hidden", "true");
    for (const [cls, tag, attrs] of [
      ["box", "rect", { x: 4, y: 4, width: 120, height: 120, rx: 28 }],
      ["sel", "rect", { x: 24, y: 36, width: 80, height: 56, rx: 8 }],
      ["t", "path", { d: "M42 48h44v11H69.5v23h-11V59H42z" }],
    ]) {
      const shape = document.createElementNS(NS, tag);
      shape.setAttribute("class", cls);
      for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
      svg.append(shape);
    }
    return svg;
  }

  const ICON = {
    close: "M6 6l12 12M18 6L6 18",
    minimize: "M6 12h12",
    expand: "M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5",
    copy: "M9 9h11v11H9zM5 15V4h11",
    check: "M5 12.5l5 5 9-10",
  };

  const CSS = `
    /* Todo con !important: dentro del panel, estas reglas le ganan a las del sitio. */
    :host {
      all: initial !important;
      display: block !important;
      position: fixed !important;
      z-index: 2147483647 !important;
      width: 320px !important;
      max-width: calc(100vw - 32px) !important;
      direction: ltr !important;
    }
    :host([hidden]) { display: none !important; }
    :host([data-minimal]) { width: max-content !important; max-width: min(320px, calc(100vw - 32px)) !important; }
    :host([data-corner="br"]) { right: 16px !important; bottom: 16px !important; }
    :host([data-corner="bl"]) { left: 16px !important; bottom: 16px !important; }
    :host([data-corner="tr"]) { right: 16px !important; top: 16px !important; }
    :host([data-corner="tl"]) { left: 16px !important; top: 16px !important; }

    [hidden] { display: none !important; }

    .panel {
      font: 14px/1.4 "Inter", system-ui, -apple-system, "Segoe UI", "Noto Sans", "Noto Sans CJK JP", sans-serif;
      -webkit-font-smoothing: antialiased;

      /* Blanco y negro. Sigue el tema claro u oscuro del sistema. */
      --bg: #ffffff;
      --fg: #0a0a0a;
      --muted: #6b6b6b;
      --faint: #9a9a9a;
      --line: #e6e6e6;
      --card: #f5f5f5;
      --hover: #efefef;
      --inv-bg: #0a0a0a;
      --inv-fg: #ffffff;
      --skel-a: #f0f0f0;
      --skel-b: #e2e2e2;
      --shadow: 0 1px 2px rgba(0, 0, 0, .06), 0 12px 32px rgba(0, 0, 0, .14);
      color-scheme: light;

      background: var(--bg);
      color: var(--fg);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 10px 14px 14px;
      box-shadow: var(--shadow);
      animation: in .14s ease-out;
    }
    @media (prefers-color-scheme: dark) {
      .panel {
        --bg: #0a0a0a;
        --fg: #fafafa;
        --muted: #9a9a9a;
        --faint: #6b6b6b;
        --line: #262626;
        --card: #161616;
        --hover: #1f1f1f;
        --inv-bg: #fafafa;
        --inv-fg: #0a0a0a;
        --skel-a: #171717;
        --skel-b: #262626;
        --shadow: 0 0 0 1px rgba(255, 255, 255, .02), 0 14px 38px rgba(0, 0, 0, .6);
        color-scheme: dark;
      }
    }
    @keyframes in {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: none; }
    }

    .head { display: flex; align-items: center; justify-content: space-between; min-height: 24px; }
    .id { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .logo { width: 16px; height: 16px; flex: none; display: block; }
    .logo .box { fill: var(--fg); }
    .logo .sel { fill: var(--bg); }
    .logo .t { fill: var(--fg); }
    .langs {
      font: 500 11px/1 ui-monospace, "JetBrains Mono", "SFMono-Regular", Menlo, monospace;
      letter-spacing: .06em;
      color: var(--muted);
    }
    .langs:empty { visibility: hidden; }
    .actions { display: flex; gap: 2px; margin-right: -5px; }

    .btn {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      color: var(--muted);
      cursor: pointer;
      flex: none;
      transition: background .12s, color .12s;
    }
    .btn:hover { color: var(--fg); background: var(--hover); }
    .btn:focus-visible { outline: 2px solid var(--fg); outline-offset: 1px; }
    .btn svg {
      width: 14px;
      height: 14px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .source {
      margin-top: 10px;
      color: var(--muted);
      font-size: 13px;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow-wrap: anywhere;
    }
    .reading { color: var(--faint); font-size: 12.5px; font-style: italic; }
    .source .reading:not(:empty)::before { content: " · "; font-style: normal; }
    .reading.to { margin-top: 2px; }
    .reading.to:empty { display: none; }

    .row { display: flex; align-items: center; gap: 8px; margin-top: 2px; }
    .main {
      flex: 1;
      min-width: 0;
      font-size: 22px;
      font-weight: 650;
      line-height: 1.25;
      letter-spacing: -.02em;
      color: var(--fg);
      overflow-wrap: anywhere;
    }
    .main.long { font-size: 15px; font-weight: 500; letter-spacing: 0; line-height: 1.4; }
    .main.error { font-size: 13.5px; font-weight: 500; letter-spacing: 0; color: var(--muted); }
    .main.loading {
      flex: none;
      width: 55%;
      height: 24px;
      border-radius: 6px;
      background: linear-gradient(90deg, var(--skel-a) 25%, var(--skel-b) 50%, var(--skel-a) 75%);
      background-size: 200% 100%;
      animation: shimmer 1.1s linear infinite;
    }
    @keyframes shimmer { to { background-position: -200% 0; } }

    .expand { display: none; }

    .note { margin-top: 2px; color: var(--faint); font-size: 12px; }
    .note:empty { display: none; }

    .label {
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: .08em;
      text-transform: uppercase;
    }

    .base:not(:empty), .term:not(:empty) {
      margin-top: 12px;
      padding: 9px 11px 10px;
      border-radius: 8px;
      background: var(--card);
      border: 1px solid var(--line);
    }
    .tense { color: var(--muted); font-size: 12px; }
    .lemma { color: var(--fg); font-size: 13px; font-weight: 650; }
    .basetr { margin-top: 1px; font-size: 16px; font-weight: 600; color: var(--fg); overflow-wrap: anywhere; }

    .term { border-left: 3px solid var(--fg) !important; }
    .term .label b { color: var(--fg); font-weight: 650; text-transform: none; letter-spacing: 0; font-size: 12.5px; }
    .def { margin-top: 3px; color: var(--fg); opacity: .86; font-size: 13px; line-height: 1.45; }

    .sentence:not(:empty) { margin-top: 12px; padding-top: 11px; border-top: 1px solid var(--line); }
    .sentence .line {
      margin-top: 3px;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.5;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      overflow-wrap: anywhere;
    }
    .sentence mark {
      background: var(--inv-bg);
      color: var(--inv-fg);
      font-weight: 600;
      border-radius: 3px;
      padding: 0 3px;
      -webkit-box-decoration-break: clone;
      box-decoration-break: clone;
    }

    .alts:not(:empty) { margin-top: 12px; display: grid; gap: 7px; }
    .alt { display: grid; gap: 1px; }
    .pos {
      color: var(--faint);
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: .08em;
      text-transform: uppercase;
    }
    .terms { color: var(--fg); font-size: 13.5px; overflow-wrap: anywhere; }

    /* Modo minimalista: solo la traducción. */
    .panel.minimal { padding: 8px 8px 8px 14px; border-radius: 10px; }
    .minimal .head, .minimal .source, .minimal .reading.to, .minimal .note, .minimal .term,
    .minimal .base, .minimal .sentence, .minimal .alts { display: none; }
    .minimal .row { margin-top: 0; }
    .minimal .main { font-size: 17px; font-weight: 600; letter-spacing: -.01em; }
    .minimal .main.long { font-size: 14.5px; font-weight: 500; }
    .minimal .main.error { font-size: 13px; }
    .minimal .main.loading { width: 90px; height: 20px; }
    .minimal .expand { display: inline-flex; }

    @media (prefers-reduced-motion: reduce) {
      .panel, .main.loading { animation: none; }
    }
  `;
})();
