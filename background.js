// TransWord · pide la traducción. Corre en segundo plano para que la página
// que estás leyendo no pueda bloquear ni ver el pedido.

const MAX_CHARS = 200;
const HISTORY_MAX = 100;
const LANGS = new Set(["en", "es", "fr", "it", "ja", "de", "pt"]);
// Idiomas en los que Wiktionary sabe decir "esto es tal tiempo de tal verbo".
const FORM_LANGS = new Set(["en", "es", "fr", "it", "de", "pt"]);
const WORD = /^\p{L}[\p{L}'’-]*$/u;

const cache = new Map();
const formCache = new Map();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.text !== "string") return;
  const text = msg.text.slice(0, MAX_CHARS);
  const from = LANGS.has(msg.from) ? msg.from : "auto";
  const to = LANGS.has(msg.to) ? msg.to : "es";

  if (msg.type === "tw-translate") {
    lookup(text, from, to).then(
      (res) => {
        sendResponse(res);
        // Las ventanas privadas no dejan rastro en "Últimas palabras".
        if (!(sender.tab && sender.tab.incognito)) remember(text, res).catch(() => {});
      },
      (err) => sendResponse({ error: String((err && err.message) || err) })
    );
    return true; // la respuesta llega después (async)
  }
  if (msg.type === "tw-context") {
    const ctx = readContext(msg.context);
    if (!ctx) return;
    withContext(text, ctx, from, to).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg.type === "tw-base") {
    baseForm(text, from, to, readContext(msg.context)).then(sendResponse, () => sendResponse(null));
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
// devuelve también la palabra traducida de nuevo con el idioma correcto.
async function withContext(text, ctx, from, to) {
  const sentence = await inContext(text, ctx, from, to);
  const word = await lookup(text, from, to).catch(() => null);
  if (from === "auto" && word && LANGS.has(sentence.lang) && sentence.lang !== word.lang) {
    const fixed = await lookup(text, sentence.lang, to).catch(() => null);
    if (fixed) return { sentence, word: fixed };
  }
  return { sentence };
}

// Traduce la frase entera con la palabra marcada (<b>…</b>) para saber cómo
// se tradujo justo esa palabra ahí. Google conserva la marca casi siempre.
function inContext(text, ctx, from, to) {
  const q = ctx.before + "<b>" + text + "</b>" + ctx.after;
  return memo("ctx|" + from + "|" + to + "|" + q, async () => {
    const res = await viaGoogle(q, from, to);
    const strip = (s) => s.replace(/<\/?b>/gi, "");
    const m = res.translation.match(/^([\s\S]*?)<b>\s*([\s\S]*?)\s*<\/b>([\s\S]*)$/i);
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

// Guarda las últimas palabras buscadas (solo en este navegador).
async function remember(text, res) {
  if (text.length > 40 || !res.translation) return;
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

  // Un reintento: recién abierto el navegador el primer pedido suele fallar.
  const word = text.toLowerCase();
  const form = await verbForm(word, lang).catch(() => verbForm(word, lang));
  if (!form) return null;

  const base = await lookup(form.lemma, lang, to);
  const verb = base.alternatives.find((alt) => alt.pos === "verbo");
  return {
    word: form.lemma,
    label: form.label,
    translation: verb ? verb.terms.slice(0, 3).join(", ") : base.translation,
  };
}

// Pregunta a Wiktionary (diccionario libre) si la palabra es un verbo
// conjugado: "went" -> { lemma: "go", label: "pasado" }. Si no, null.
async function verbForm(word, lang) {
  const key = lang + "|" + word;
  if (formCache.has(key)) return formCache.get(key);

  const res = await fetch(
    "https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(word),
    { signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok && res.status !== 404) throw new Error("wiktionary " + res.status);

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

// Traducción con memoria: lo ya consultado no se vuelve a pedir.
function lookup(text, from, to) {
  return memo(from + "|" + to + "|" + text.toLowerCase(), () =>
    viaGoogle(text, from, to).catch(() => viaMyMemory(text, from, to)) // plan B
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
async function viaGoogle(text, from, to) {
  const url =
    "https://translate.googleapis.com/translate_a/single" +
    `?client=gtx&sl=${from}&tl=${to}&hl=es&dt=t&dt=bd&dt=rm&q=` +
    encodeURIComponent(text);
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error("google " + res.status);
  const data = await res.json();

  const parts = Array.isArray(data[0]) ? data[0] : [];
  const translation = parts
    .map((part) => (part && typeof part[0] === "string" ? part[0] : ""))
    .join("")
    .trim();
  if (!translation) throw new Error("google sin resultado");

  // El último tramo trae las lecturas: [null, null, destino, origen].
  const last = parts[parts.length - 1];
  const hasReading = Array.isArray(last) && typeof last[0] !== "string";
  const readingTo = hasReading && typeof last[2] === "string" ? last[2] : "";
  const reading = hasReading && typeof last[3] === "string" ? last[3] : "";

  const alternatives = (Array.isArray(data[1]) ? data[1] : [])
    .map((entry) => ({
      pos: String(entry[0] || ""),
      terms: (Array.isArray(entry[1]) ? entry[1] : []).slice(0, 5).map(String),
    }))
    .filter((alt) => alt.terms.length);

  const lang = typeof data[2] === "string" ? data[2].toLowerCase() : from;
  return { translation, alternatives, lang, to, reading, readingTo, source: "Google" };
}

// MyMemory (gratis, sin clave, unas 5000 letras por día).
async function viaMyMemory(text, from, to) {
  // MyMemory no detecta el idioma solo: se adivina por el tipo de letra.
  const lang =
    from !== "auto" ? from : /[぀-ヿ一-鿿]/.test(text) ? "ja" : "en";
  const url =
    `https://api.mymemory.translated.net/get?langpair=${lang}|${to}&q=` +
    encodeURIComponent(text);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("mymemory " + res.status);
  const data = await res.json();

  const translation = String(
    (data.responseData && data.responseData.translatedText) || ""
  ).trim();
  if (!translation || data.responseStatus !== 200) {
    throw new Error("sin traducción");
  }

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
    alternatives: terms.length ? [{ pos: "también", terms }] : [],
    lang,
    to,
    reading: "",
    readingTo: "",
    source: "MyMemory",
  };
}
