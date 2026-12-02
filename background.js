// TransWord · pide la traducción. Corre en segundo plano para que la página
// que estás leyendo no pueda bloquear ni ver el pedido.

const MAX_CHARS = 200;
const HISTORY_MAX = 100;
const LANGS = new Set(["en", "es", "fr", "it", "ja", "de", "pt"]);
// Idiomas en los que Wiktionary sabe decir "esto es tal tiempo de tal verbo".
const FORM_LANGS = new Set(["en", "es", "fr", "it", "de", "pt"]);
const WORD = /^\p{L}[\p{L}'’-]*$/u;

// Google contesta los tipos de palabra (sustantivo, verbo…) en el idioma "hl".
// "verb" es cómo llama a los verbos en ese idioma: si cambia uno, cambia el otro.
const GOOGLE_LABELS = { hl: "es", verb: "verbo" };
// Ningún pedido lleva cookies ni dice desde qué página salió.
const PRIVATE = { credentials: "omit", referrerPolicy: "no-referrer" };
// Wikimedia pide que cada programa que usa su API diga quién es.
const WIKI_CLIENT =
  "TransWord/" + chrome.runtime.getManifest().version + " (https://github.com/naelserin1/transword)";
// Cuánto esperar antes de volver a pedirle a un servicio que avisó "demasiados pedidos".
const PAUSE_MS = 2 * 60 * 1000;

const cache = new Map();
const formCache = new Map();
const pausedUntil = { google: 0, wiktionary: 0 };
let wiktionaryGone = false; // Wikimedia avisó que ese servicio ya no existe

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;

  // Un marco abrió su panel: avisar a los demás marcos de la pestaña.
  if (msg.type === "tw-shown") {
    if (sender.tab) {
      const sent = chrome.tabs.sendMessage(sender.tab.id, { type: "tw-shown", frame: String(msg.frame) });
      if (sent && sent.catch) sent.catch(() => {});
    }
    return;
  }

  if (typeof msg.text !== "string") return;
  const text = msg.text.slice(0, MAX_CHARS);
  const from = LANGS.has(msg.from) ? msg.from : "auto";
  const to = LANGS.has(msg.to) ? msg.to : "es";
  const ctx = readContext(msg.context);
  // Las ventanas privadas no dejan rastro en "Últimas palabras".
  const keep = !(sender.tab && sender.tab.incognito);

  if (msg.type === "tw-translate") {
    lookup(text, from, to).then(
      (res) => {
        sendResponse(res);
        // Con frase alrededor guarda "tw-context": recién ahí se sabe si hubo
        // que corregir el idioma, y se guarda la traducción corregida.
        if (keep && !ctx) remember(text, res);
      },
      (err) => sendResponse({ error: String((err && err.message) || err), code: (err && err.code) || "down" })
    );
    return true; // la respuesta llega después (async)
  }
  if (msg.type === "tw-context") {
    if (!ctx) return;
    const run = withContext(text, ctx, from, to);
    run.then(
      (res) => sendResponse(res.sentence ? { sentence: res.sentence, word: res.fixed ? res.word : null } : null),
      () => sendResponse(null)
    );
    if (keep) run.then((res) => res.word && remember(text, res.word), () => {});
    return true;
  }
  if (msg.type === "tw-base") {
    baseForm(text, from, to, ctx).then(sendResponse, () => sendResponse(null));
    return true;
  }
});

// La oración donde está la palabra: { before: "We need to ", after: " the ports." }.
function readContext(ctx) {
  if (!ctx || typeof ctx.before !== "string" || typeof ctx.after !== "string") return null;
  return { before: ctx.before.slice(-300), after: ctx.after.slice(0, 300) };
}

// La frase traducida. Llega después que la palabra sola, para no frenarla.
// Si la palabra suelta se detectó en otro idioma (la frase no se equivoca),
// "word" es la palabra traducida de nuevo con el idioma correcto y "fixed" lo avisa.
async function withContext(text, ctx, from, to) {
  const [sentence, word] = await Promise.all([
    inContext(text, ctx, from, to).catch(() => null),
    lookup(text, from, to).catch(() => null),
  ]);
  if (from === "auto" && sentence && word && LANGS.has(sentence.lang) && sentence.lang !== word.lang) {
    const fixed = await lookup(text, sentence.lang, to).catch(() => null);
    if (fixed) return { sentence, word: fixed, fixed: true };
  }
  return { sentence, word, fixed: false };
}

// Traduce la frase entera con la palabra marcada (<b>…</b>) para saber cómo
// se tradujo justo esa palabra ahí. Google conserva la marca casi siempre.
function inContext(text, ctx, from, to) {
  const q = ctx.before + "<b>" + text + "</b>" + ctx.after;
  // En páginas que enseñan HTML la frase puede traer su propio <b>: ahí no se
  // puede saber cuál es la marca, y se muestra la frase sin resaltar la palabra.
  const clash = /<\/?b>/i.test(ctx.before + text + ctx.after);
  return memo("ctx|" + from + "|" + to + "|" + q, async () => {
    const res = await viaGoogle(q, from, to);
    const strip = (s) => s.replace(/<\/?b>/gi, "");
    const count = (re) => (res.translation.match(re) || []).length;
    const one = !clash && count(/<b>/gi) === 1 && count(/<\/b>/gi) === 1;
    const m = one && res.translation.match(/^([\s\S]*?)<b>\s*([\s\S]*?)\s*<\/b>([\s\S]*)$/i);
    const word = m ? strip(m[2]).trim() : "";
    return word
      ? { before: strip(m[1]), word, after: strip(m[3]), lang: res.lang, source: "Google" }
      : { before: strip(res.translation), word: "", after: "", lang: res.lang, source: "Google" };
  });
}

// Idioma del texto: el elegido, o el que detecta Google (mejor con la frase).
async function sourceLang(text, ctx, from, to) {
  if (from !== "auto") return from;
  if (ctx) {
    const sent = await inContext(text, ctx, from, to).catch(() => null);
    if (sent && LANGS.has(sent.lang)) return sent.lang;
  }
  return (await lookup(text, from, to)).lang;
}

// Guarda las últimas palabras buscadas (solo en este navegador). Las guarda
// de a una, en fila: dos búsquedas que terminan juntas no se pisan.
let saving = Promise.resolve();
function remember(text, res) {
  saving = saving.then(() => save(text, res)).catch(() => {});
  return saving;
}

async function save(text, res) {
  if (text.length > 40 || !res || !res.translation) return;
  const { history } = await chrome.storage.local.get({ history: [] });
  const key = text.toLowerCase();
  const old = history.find((h) => h.w.toLowerCase() === key && h.to === res.to);
  const next = history.filter((h) => h !== old);
  next.unshift({ w: text, t: res.translation, to: res.to, n: old ? old.n + 1 : 1 });
  await chrome.storage.local.set({ history: next.slice(0, HISTORY_MAX) });
}

// Si es un verbo conjugado, devuelve su forma normal traducida:
// "went" -> { word: "go", label: "pasado", translation: "ir, pasar, salir" }.
async function baseForm(text, from, to, ctx) {
  if (text.length > 40 || !WORD.test(text)) return null;
  const lang = await sourceLang(text, ctx, from, to);
  if (!FORM_LANGS.has(lang) || lang === to) return null;

  // Un reintento si el pedido no llegó: recién abierto el navegador el primero
  // suele fallar. El reintento va sin la identificación, por si es lo que molesta.
  const word = text.toLowerCase();
  const form = await verbForm(word, lang, true).catch(() => verbForm(word, lang, false));
  if (!form) return null;

  const base = await lookup(form.lemma, lang, to);
  const verb = base.alternatives.find((alt) => alt.verb);
  return {
    word: form.lemma,
    label: form.label,
    translation: verb ? verb.terms.slice(0, 3).join(", ") : base.translation,
  };
}

// Pregunta a Wiktionary (diccionario libre) si la palabra es un verbo
// conjugado: "went" -> { lemma: "go", label: "pasado" }. Si no, null.
// Es un servicio experimental de Wikimedia: si lo retiran o lo limitan, la
// traducción sigue andando, solo que sin el dato del verbo.
async function verbForm(word, lang, identify) {
  const key = lang + "|" + word;
  if (formCache.has(key)) return formCache.get(key);
  if (wiktionaryGone || Date.now() < pausedUntil.wiktionary) return null;

  const res = await request(
    "https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(word),
    6000,
    identify ? { "Api-User-Agent": WIKI_CLIENT } : undefined
  );
  if (res.status === 410 || res.status === 501) {
    wiktionaryGone = true; // el servicio ya no existe: no seguir preguntando
    return null;
  }
  if (res.status === 429 || res.status === 503) pausedUntil.wiktionary = Date.now() + PAUSE_MS;
  // Otro error del servidor: sin dato por ahora, y se pregunta de nuevo la próxima vez.
  if (!res.ok && res.status !== 404) return null;

  let form = null;
  const data = res.ok ? await res.json() : {};
  const entries = Array.isArray(data[lang]) ? data[lang] : [];
  const isFormOf = (d) => String(d.definition || "").includes("form-of-definition");
  // "ports" es casi siempre el plural de "port", no "él porta".
  const isPlural =
    lang === "en" &&
    entries.some((e) => e.partOfSpeech === "Noun" && (e.definitions || []).some(isFormOf));

  search: for (const entry of entries) {
    // En francés, italiano, etc. los participios van aparte de los verbos.
    if (entry.partOfSpeech !== "Verb" && entry.partOfSpeech !== "Participle") continue;
    for (const def of entry.definitions || []) {
      const html = String(def.definition || "");
      // "usage-label" marca usos raros o dialectales: no sirven para estudiar.
      if (!isFormOf(def) || html.includes("usage-label")) continue;
      const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const match = plain.match(/^(.*?)\bof ([\p{L}'’-]+)(.*)$/u);
      const label = match && tenseLabel(match[1] + " " + match[3], lang);
      if (!label || match[2].toLowerCase() === word) continue;
      if (label.startsWith("presente") && isPlural) continue;
      form = { lemma: match[2].toLowerCase(), label };
      break search;
    }
  }

  if (formCache.size > 500) formCache.clear();
  formCache.set(key, form);
  return form;
}

function tenseLabel(description, lang) {
  const d = description.toLowerCase();
  const past = /simple past|past tense|past historic|preterite/.test(d);
  const participle = d.includes("past participle");
  if (past && participle) return "pasado y participio";
  if (participle) return "participio";
  if (past) return "pasado";
  if (d.includes("present participle") || d.includes("gerund")) {
    return lang === "en" ? "forma -ing" : "gerundio";
  }
  if (d.includes("imperfect")) return "imperfecto";
  if (d.includes("future")) return "futuro";
  if (d.includes("conditional")) return "condicional";
  if (lang === "en" && d.includes("third-person singular")) return "presente (él/ella)";
  if (d.includes("present")) return "presente";
  if (d.includes("subjunctive")) return "subjuntivo";
  if (d.includes("imperative")) return "imperativo";
  return lang === "en" ? null : "forma";
}

// Un error con su motivo, para que el panel pueda explicarlo:
// "offline" (sin internet), "limit" (demasiados pedidos) o "down" (no responde).
function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

async function request(url, ms, headers) {
  try {
    return await fetch(url, { ...PRIVATE, headers, signal: AbortSignal.timeout(ms) });
  } catch (err) {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    throw fail(offline ? "offline" : "down", String((err && err.message) || err));
  }
}

// Traducción con memoria: lo ya consultado no se vuelve a pedir.
// Ninguno de los dos traductores promete estar siempre: si fallan los dos,
// el error dice el motivo más útil para quien lee (sin internet > límite > caído).
function lookup(text, from, to) {
  return memo(from + "|" + to + "|" + text.toLowerCase(), () =>
    viaGoogle(text, from, to).catch((first) =>
      viaMyMemory(text, from, to).catch((second) => {
        const code = ["offline", "limit"].find((c) => first.code === c || second.code === c);
        throw fail(code || "down", first.message + " · " + second.message);
      })
    )
  );
}

function memo(key, make) {
  if (cache.has(key)) return cache.get(key);

  const pending = make();
  if (cache.size > 500) cache.clear();
  cache.set(key, pending);
  // El plan B traduce peor: no se guarda, así la próxima vez se reintenta Google.
  pending.then(
    (res) => res.source !== "Google" && cache.delete(key),
    () => cache.delete(key)
  );
  return pending;
}

// Traductor de Google (gratis, sin clave). Devuelve también sinónimos por
// tipo de palabra y la lectura en letras latinas (para japonés).
// Es una dirección no oficial, sin límites publicados: puede negarse (429).
async function viaGoogle(text, from, to) {
  if (Date.now() < pausedUntil.google) throw fail("limit", "google en pausa");
  const url =
    "https://translate.googleapis.com/translate_a/single" +
    `?client=gtx&sl=${from}&tl=${to}&hl=${GOOGLE_LABELS.hl}&dt=t&dt=bd&dt=rm&q=` +
    encodeURIComponent(text);
  const res = await request(url, 12000);
  if (res.status === 429) {
    pausedUntil.google = Date.now() + PAUSE_MS; // un rato sin insistir: va directo al plan B
    throw fail("limit", "google 429");
  }
  if (!res.ok) throw fail("down", "google " + res.status);
  const data = await res.json();

  const parts = Array.isArray(data[0]) ? data[0] : [];
  const translation = parts
    .map((part) => (part && typeof part[0] === "string" ? part[0] : ""))
    .join("")
    .trim();
  if (!translation) throw fail("down", "google sin resultado");

  // El último tramo trae las lecturas: [null, null, destino, origen].
  const last = parts[parts.length - 1];
  const hasReading = Array.isArray(last) && typeof last[0] !== "string";
  const readingTo = hasReading && typeof last[2] === "string" ? last[2] : "";
  const reading = hasReading && typeof last[3] === "string" ? last[3] : "";

  const alternatives = (Array.isArray(data[1]) ? data[1] : [])
    .map((entry) => ({
      pos: String(entry[0] || ""),
      verb: entry[0] === GOOGLE_LABELS.verb,
      terms: (Array.isArray(entry[1]) ? entry[1] : []).slice(0, 5).map(String),
    }))
    .filter((alt) => alt.terms.length);

  const lang = typeof data[2] === "string" ? data[2].toLowerCase() : from;
  return { translation, alternatives, lang, to, reading, readingTo, source: "Google" };
}

// MyMemory (gratis, sin clave, unas 5000 letras por día).
async function viaMyMemory(text, from, to) {
  // MyMemory no detecta el idioma solo: se adivina por el tipo de letra.
  const lang = from !== "auto" ? from : /[\u3040-\u30FF\u4E00-\u9FFF]/.test(text) ? "ja" : "en";
  const url =
    `https://api.mymemory.translated.net/get?langpair=${lang}|${to}&q=` +
    encodeURIComponent(text);
  const res = await request(url, 8000);
  const data = await res.json().catch(() => ({}));

  const translation = String(
    (data.responseData && data.responseData.translatedText) || ""
  ).trim();
  const status = Number(data.responseStatus);
  // Cuando se acaba el cupo del día, MyMemory lo avisa en lugar de traducir.
  if (res.status === 429 || status === 429 || /^MYMEMORY WARNING/i.test(translation)) {
    throw fail("limit", "mymemory sin cupo");
  }
  if (!res.ok || !translation || status !== 200) throw fail("down", "mymemory " + res.status);

  const seen = new Set([translation.toLowerCase(), text.toLowerCase()]);
  const terms = [];
  for (const m of Array.isArray(data.matches) ? data.matches : []) {
    const t = String(m.translation || "").trim();
    if (!t || Number(m.match) < 0.9 || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    terms.push(t);
    if (terms.length === 4) break;
  }

  return {
    translation,
    alternatives: terms.length ? [{ pos: "también", verb: false, terms }] : [],
    lang,
    to,
    reading: "",
    readingTo: "",
    source: "MyMemory",
  };
}
