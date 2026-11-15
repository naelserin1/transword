const LANGS = [
  ["en", "Inglés"],
  ["es", "Español"],
  ["fr", "Francés"],
  ["it", "Italiano"],
  ["ja", "Japonés"],
  ["de", "Alemán"],
  ["pt", "Portugués"],
];
const DEFAULTS = { enabled: true, corner: "br", minimal: false, from: "auto", to: "es" };

const $ = (id) => document.getElementById(id);
$("ver").textContent = "v" + chrome.runtime.getManifest().version;

function fill(select, options) {
  for (const [value, label] of options) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  }
}
fill($("from"), [["auto", "Detectar"], ...LANGS]);
fill($("to"), LANGS);

chrome.storage.local.get(DEFAULTS, (cfg) => {
  $("enabled").checked = cfg.enabled;
  $("minimal").checked = cfg.minimal;
  $("corner").value = cfg.corner;
  $("from").value = cfg.from;
  $("to").value = cfg.to;
});

for (const id of ["enabled", "minimal"]) {
  $(id).addEventListener("change", () => chrome.storage.local.set({ [id]: $(id).checked }));
}
for (const id of ["corner", "from", "to"]) {
  $(id).addEventListener("change", () => chrome.storage.local.set({ [id]: $(id).value }));
}

function showHistory(history) {
  const list = $("history");
  list.replaceChildren();
  $("clear").hidden = !history.length;

  if (!history.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Acá van a aparecer las palabras que traduzcas.";
    list.append(empty);
    return;
  }
  for (const item of history.slice(0, 40)) {
    const li = document.createElement("li");
    for (const [cls, text] of [["w", item.w], ["t", item.t], ["n", item.n > 1 ? "×" + item.n : ""]]) {
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = text;
      li.append(span);
    }
    list.append(li);
  }
}

chrome.storage.local.get({ history: [] }, ({ history }) => showHistory(history));
chrome.storage.onChanged.addListener((changes) => {
  if (changes.history) showHistory(changes.history.newValue || []);
  if (changes.minimal) $("minimal").checked = !!changes.minimal.newValue;
});
$("clear").addEventListener("click", () => chrome.storage.local.set({ history: [] }));
