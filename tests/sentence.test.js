const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./load");

const sentence = load("sentence.js").TW_SENTENCE;
// Los objetos vienen de otro contexto: se comparan como texto.
const same = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));

test("se queda con la oración de la palabra", () => {
  same(sentence("First one. We then ", "went", " for a public exploit. And more."), {
    before: "We then ",
    after: " for a public exploit.",
  });
});

test("junta los espacios y saltos de línea", () => {
  same(sentence("We   need\nto ", "scan", "  the\n ports"), {
    before: "We need to ",
    after: " the ports",
  });
});

test("corta en los puntos japoneses", () => {
  same(sentence("最初の文です。これは", "猫", "の写真です。次の文。"), {
    before: "これは",
    after: "の写真です。",
  });
});

test("los espacios de la selección pasan a la frase", () => {
  same(sentence("We need to", " scan ", "the ports now."), {
    before: "We need to ",
    after: " the ports now.",
  });
});

test("sin una frase alrededor no hay contexto", () => {
  assert.equal(sentence("", "Login", ""), null);
  assert.equal(sentence("- ", "Home", " |"), null);
});

test("limita el largo a cada lado", () => {
  const long = "word ".repeat(200);
  const out = sentence(long, "scan", " " + long);
  assert.ok(out.before.length <= 300);
  assert.ok(out.after.length <= 300);
});
