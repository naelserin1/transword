const test = require("node:test");
const assert = require("node:assert/strict");
const { loadBackground, reply, google } = require("./load");

const isGoogle = (url) => url.includes("translate.googleapis.com");
const query = (url) => new URL(url).searchParams;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

test("tenseLabel reconoce los tiempos verbales", () => {
  const { tenseLabel } = loadBackground(async () => reply(500)).context;
  assert.equal(tenseLabel("simple past and past participle", "en"), "pasado y participio");
  assert.equal(tenseLabel("simple past", "en"), "pasado");
  assert.equal(tenseLabel("past participle", "en"), "participio");
  assert.equal(tenseLabel("present participle and gerund", "en"), "forma -ing");
  assert.equal(tenseLabel("gerund", "fr"), "gerundio");
  assert.equal(tenseLabel("third-person singular simple present indicative", "en"), "presente (él/ella)");
  assert.equal(tenseLabel("first-person singular future", "fr"), "futuro");
  assert.equal(tenseLabel("plural", "en"), null);
  assert.equal(tenseLabel("inflection", "de"), "forma");
});

test("los pedidos no llevan cookies ni dicen de qué página salen", async () => {
  const seen = [];
  const { send } = loadBackground(async (url, options) => {
    seen.push(options);
    return reply(200, google("fue"));
  });
  await send({ type: "tw-translate", text: "went", from: "auto", to: "es" });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].credentials, "omit");
  assert.equal(seen[0].referrerPolicy, "no-referrer");
});

test("si Google se niega (429) traduce MyMemory y Google descansa", async () => {
  let googleCalls = 0;
  const { send } = loadBackground(async (url) => {
    if (isGoogle(url)) {
      googleCalls++;
      return reply(429);
    }
    return reply(200, { responseStatus: 200, responseData: { translatedText: "fue" }, matches: [] });
  });
  const first = await send({ type: "tw-translate", text: "went", from: "en", to: "es" });
  assert.equal(first.translation, "fue");
  assert.equal(first.source, "MyMemory");
  await send({ type: "tw-translate", text: "ports", from: "en", to: "es" });
  assert.equal(googleCalls, 1); // la segunda fue directo al plan B
});

test("si los dos traductores se niegan, el error dice que es un límite", async () => {
  const { send } = loadBackground(async (url) =>
    isGoogle(url)
      ? reply(429)
      : reply(429, { responseStatus: 429, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY." } })
  );
  const res = await send({ type: "tw-translate", text: "went", from: "en", to: "es" });
  assert.equal(res.code, "limit");
});

test("sin internet, el error lo dice", async () => {
  const { context, send } = loadBackground(async () => {
    throw new TypeError("Failed to fetch");
  });
  context.navigator.onLine = false;
  const res = await send({ type: "tw-translate", text: "went", from: "en", to: "es" });
  assert.equal(res.code, "offline");
});

test("si los servidores fallan, el error es 'no responde'", async () => {
  const { send } = loadBackground(async () => reply(500, {}));
  const res = await send({ type: "tw-translate", text: "went", from: "en", to: "es" });
  assert.equal(res.code, "down");
});

test("si Wiktionary retiró el servicio (410), no se le vuelve a preguntar", async () => {
  let wiktionaryCalls = 0;
  const { send } = loadBackground(async (url) => {
    if (url.includes("wiktionary")) {
      wiktionaryCalls++;
      return reply(410);
    }
    return reply(200, google("fue"));
  });
  assert.equal(await send({ type: "tw-base", text: "went", from: "en", to: "es" }), null);
  assert.equal(await send({ type: "tw-base", text: "saw", from: "en", to: "es" }), null);
  assert.equal(wiktionaryCalls, 1);
});

test("Wiktionary: se identifica, y reintenta sin identificarse si el pedido no llega", async () => {
  const headers = [];
  const { send } = loadBackground(async (url, options) => {
    if (url.includes("wiktionary")) {
      headers.push(options.headers);
      if (headers.length === 1) throw new TypeError("Failed to fetch");
      return reply(200, {
        en: [{ partOfSpeech: "Verb", definitions: [{ definition: '<span class="form-of-definition">simple past of <a>go</a></span>' }] }],
      });
    }
    return reply(200, google("ir", "en", [["verbo", ["ir", "pasar", "salir", "andar"]]]));
  });
  const base = await send({ type: "tw-base", text: "went", from: "en", to: "es" });
  assert.equal(JSON.stringify(base), JSON.stringify({ word: "go", label: "pasado", translation: "ir, pasar, salir" }));
  assert.match(headers[0]["Api-User-Agent"], /^TransWord\//);
  assert.equal(headers[1], undefined);
});

test("la frase marca la palabra traducida", async () => {
  const { send } = loadBackground(async (url) => {
    const q = query(url).get("q");
    return reply(200, google(q.includes("<b>") ? "Luego <b>buscamos</b> un exploit." : "fue"));
  });
  const context = { before: "We then ", after: " for an exploit." };
  const res = await send({ type: "tw-context", text: "went", context, from: "en", to: "es" });
  assert.equal(res.sentence.word, "buscamos");
  assert.equal(res.sentence.before, "Luego ");
  assert.equal(res.sentence.after, " un exploit.");
});

test("si la frase ya trae su propio <b>, no se adivina cuál es la marca", async () => {
  const { send } = loadBackground(async (url) => {
    const q = query(url).get("q");
    return reply(200, google(q.includes("<b>") ? "Usá <b> para <b>resaltar</b> texto." : "resaltar"));
  });
  const context = { before: "Use <b> to ", after: " text." };
  const res = await send({ type: "tw-context", text: "highlight", context, from: "en", to: "es" });
  assert.equal(res.sentence.word, "");
  assert.equal(res.sentence.before, "Usá  para resaltar texto.");
});

test("dos búsquedas que terminan juntas quedan las dos guardadas", async () => {
  const { send, store } = loadBackground(async (url) => reply(200, google("t-" + query(url).get("q"))));
  await Promise.all(
    ["one", "two", "three"].map((text) => send({ type: "tw-translate", text, from: "en", to: "es" }))
  );
  await pause(100);
  assert.deepEqual(store.history.map((h) => h.w).sort(), ["one", "three", "two"]);
});

test("se guarda la traducción corregida cuando la frase cambia el idioma", async () => {
  // "pie" suelto se detecta como español; en la frase, como inglés.
  const { send, store } = loadBackground(async (url) => {
    const q = query(url);
    if (q.get("q").includes("<b>")) return reply(200, google("Comí una <b>tarta</b> ayer.", "en"));
    return reply(200, q.get("sl") === "en" ? google("tarta", "en") : google("pie", "es"));
  });
  const context = { before: "I ate a ", after: " yesterday." };
  const msg = { text: "pie", context, from: "auto", to: "es" };
  const [inSentence, alone] = await Promise.all([
    send({ ...msg, type: "tw-context" }),
    send({ ...msg, type: "tw-translate" }),
  ]);
  assert.equal(alone.translation, "pie");
  assert.equal(inSentence.word.translation, "tarta");
  await pause(100);
  assert.equal(store.history.length, 1); // una sola entrada, contada una vez
  assert.equal(store.history[0].t, "tarta");
  assert.equal(store.history[0].n, 1);
});

test("las ventanas privadas no guardan nada", async () => {
  const { send, store } = loadBackground(async () => reply(200, google("fue")));
  const context = { before: "We then ", after: " for an exploit." };
  const tab = { tab: { id: 1, incognito: true } };
  await send({ type: "tw-translate", text: "went", from: "en", to: "es" }, tab);
  await send({ type: "tw-context", text: "went", context, from: "en", to: "es" }, tab);
  await pause(100);
  assert.equal(store.history.length, 0);
});
