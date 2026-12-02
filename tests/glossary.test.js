const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./load");

const find = load("glossary.js").TW_FIND_TERM;

test("un término que solo existe en hacking es seguro", () => {
  for (const word of ["privesc", "wordlists", "XSS", "rootkit", "Kerberoasting"]) {
    const term = find(word, null);
    assert.ok(term, word);
    assert.equal(term.amb, false, word);
  }
});

test("una palabra de todos los días se marca como ambigua", () => {
  const words = ["root", "roots", "scope", "binary", "banner", "scan", "token", "hash", "bypass", "engagement", "listener", "shell", "IDs"];
  for (const word of words) {
    const term = find(word, null);
    assert.ok(term, word);
    assert.equal(term.amb, true, word);
  }
});

test("dentro de una frase del glosario deja de ser ambigua", () => {
  const term = find("shell", { before: "We got a reverse ", after: " on the box." });
  assert.equal(term.t, "reverse shell");
  assert.equal(term.amb, false);

  assert.equal(find("scan", { before: "Run a port ", after: " first." }).amb, false);
  assert.equal(find("in scope", null).amb, false);
});

test("encuentra plurales y verbos conjugados", () => {
  assert.equal(find("exploiting", null).t, "exploit");
  assert.equal(find("proxies", null).t, "proxy");
  assert.equal(find("spawned", null).t, "spawn");
});

test("lo que no es un término no devuelve nada", () => {
  assert.equal(find("garden", null), null);
  assert.equal(find("", null), null);
  assert.equal(find("one two three four five", null), null);
});
