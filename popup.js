const LANGS = [
  ["en", "Inglés"],
  ["es", "Español"],
  ["fr", "Francés"],
  ["it", "Italiano"],
  ["ja", "Japonés"],
  ["de", "Alemán"],
  ["pt", "Portugués"],
];
const DEFAULTS = {
  enabled: true,
  corner: "br",
  minimal: false,
  from: "auto",
  to: "es",
  glossary: "all",
  glossarySites: [],
};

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
  $("glossary").value = cfg.glossary;
  sites = Array.isArray(cfg.glossarySites) ? cfg.glossarySites : [];
  showSite();
});

for (const id of ["enabled", "minimal"]) {
  $(id).addEventListener("change", () => chrome.storage.local.set({ [id]: $(id).checked }));
}
for (const id of ["corner", "from", "to", "glossary"]) {
  $(id).addEventListener("change", () => chrome.storage.local.set({ [id]: $(id).value }));
}

// Glosario "solo en mis sitios": un interruptor para el sitio de esta pestaña.
let sites = [];
let site = "";

function showSite() {
  $("site-line").hidden = $("glossary").value !== "sites" || !site;
  $("site").textContent = site;
  $("site-on").checked = sites.includes(site);
}
$("glossary").addEventListener("change", showSite);
$("site-on").addEventListener("change", () => {
  sites = sites.filter((s) => s !== site);
  if ($("site-on").checked) sites.push(site);
  chrome.storage.local.set({ glossarySites: sites });
});

// La pestaña dice en qué sitio estás. En páginas del navegador (ajustes,
// pestaña nueva) nadie contesta y el interruptor no se muestra.
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (!tabs || !tabs[0] || tabs[0].id === undefined) return;
  chrome.tabs.sendMessage(tabs[0].id, { type: "tw-site" }, { frameId: 0 }, (hostname) => {
    void chrome.runtime.lastError;
    site = String(hostname || "").toLowerCase().replace(/^www\./, "");
    showSite();
  });
});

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
