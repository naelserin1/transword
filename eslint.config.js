// Revisa errores comunes en el código de la extensión y en las pruebas.
const js = require("@eslint/js");

const browser = {
  AbortSignal: "readonly",
  Element: "readonly",
  NodeFilter: "readonly",
  URL: "readonly",
  chrome: "readonly",
  document: "readonly",
  fetch: "readonly",
  globalThis: "readonly",
  location: "readonly",
  navigator: "readonly",
  setTimeout: "readonly",
  window: "readonly",
};

const node = {
  AbortSignal: "readonly",
  URL: "readonly",
  __dirname: "readonly",
  console: "readonly",
  module: "writable",
  require: "readonly",
  setTimeout: "readonly",
};

module.exports = [
  { ignores: ["dist/", "store/", "node_modules/"] },
  js.configs.recommended,
  {
    files: ["*.js"],
    ignores: ["eslint.config.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: browser },
    rules: { "no-empty": ["error", { allowEmptyCatch: true }] },
  },
  {
    files: ["tests/**/*.js", "eslint.config.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: node },
  },
];
