// Carga un archivo de la extensión fuera del navegador, con lo mínimo que
// necesita del entorno, y devuelve sus funciones globales para probarlas.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load(file, globals = {}) {
  const context = vm.createContext({ AbortSignal, URL, console, setTimeout, ...globals });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
  return context;
}

// background.js con un navegador de mentira: `fetch` lo define cada prueba.
function loadBackground(fetch) {
  const store = { history: [] };
  const listeners = [];
  const chrome = {
    runtime: {
      getManifest: () => ({ version: "0.0.0" }),
      onMessage: { addListener: (fn) => listeners.push(fn) },
    },
    tabs: { sendMessage: () => Promise.resolve() },
    storage: {
      local: {
        // Con demora, como el navegador real: así se nota si dos guardados se pisan.
        get: async (defaults) => {
          await new Promise((done) => setTimeout(done, 5));
          return { ...defaults, ...JSON.parse(JSON.stringify(store)) };
        },
        set: async (values) => {
          await new Promise((done) => setTimeout(done, 5));
          Object.assign(store, JSON.parse(JSON.stringify(values)));
        },
      },
    },
  };
  const context = load("background.js", { chrome, fetch, navigator: { onLine: true } });
  // Manda un mensaje como lo haría una pestaña y espera la respuesta.
  const send = (msg, sender = { tab: { id: 1, incognito: false } }) =>
    new Promise((resolve) => {
      if (listeners[0](msg, sender, resolve) !== true) resolve(undefined);
    });
  return { context, store, send };
}

// Una respuesta de servidor de mentira.
const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

// Lo que contesta Google: [[[traducción, original]], diccionario, idioma].
const google = (translation, lang = "en", dictionary = null) => [[[translation, ""]], dictionary, lang];

module.exports = { load, loadBackground, reply, google };
