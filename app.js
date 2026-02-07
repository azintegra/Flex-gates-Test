
const $ = (s) => document.querySelector(s);

const state = {
  rows: [],
  filtered: [],
  q: "",
  tab: "apartments",
  open: new Set(),
};

function normType(t) {
  const v = String(t || "").trim().toLowerCase();
  if (["apartment","apartments","apt","apts"].includes(v)) return "apartment";
  if (["business","businesses","commercial","hotel","venue","hoa"].includes(v)) return "business";
  return "residential";
}

function tabToType(tab) {
  if (tab === "apartments") return "apartment";
  if (tab === "businesses") return "business";
  if (tab === "residential") return "residential";
  return "all";
}

function parseCSV(text) {
  const rows = text.trim().split("\n").map(r => r.split(","));
  return rows;
}

function rowMatches(r, q) {
  if (!q) return true;
  const hay = Object.values(r).join(" ").toLowerCase();
  return hay.includes(q);
}

function applyFilters() {
  const q = state.q.toLowerCase();
  const tabType = tabToType(state.tab);

  let out = state.rows.filter(r => rowMatches(r, q));
  if (tabType !== "all") out = out.filter(r => r.type === tabType);
  state.filtered = out;
}

function groupByCommunity(rows) {
  const map = {};
  rows.forEach(r => {
    const key = r.community || "Unsorted";
    if (!map[key]) map[key] = [];
    map[key].push(r);
  });
  return map;
}

function render() {
  applyFilters();
  const list = document.querySelector("#list");
  const summary = document.querySelector("#summary");

  const groups = groupByCommunity(state.filtered);
  const keys = Object.keys(groups);

  summary.innerHTML = `${state.filtered.length} shown • ${keys.length} groups`;

  list.innerHTML = keys.map(k => {
    const items = groups[k];
    return `
      <div class="group">
        <button class="group-header" data-toggle="${k}">
          <span>${k}</span>
          <span>${items.length}</span>
        </button>
        <div class="group-body">
          ${items.map(r => `
            <div class="card">
              <div class="addr">${r.address}</div>
              <div class="codes">
                ${r.gate ? `<button class="chip" data-copy="${r.gate}">Gate ${r.gate}</button>` : ""}
                ${r.alternate ? `<button class="chip" data-copy="${r.alternate}">Alt ${r.alternate}</button>` : ""}
                ${r.locker ? `<button class="chip" data-copy="${r.locker}">Locker ${r.locker}</button>` : ""}
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }).join("");
}

async function loadData() {
  const res = await fetch(`./data.csv?v=${Date.now()}`);
  const csv = await res.text();
  const table = parseCSV(csv);

  const headers = table[0];
  const idx = (n) => headers.indexOf(n);

  state.rows = table.slice(1).map(r => ({
    community: r[idx("community")],
    address: r[idx("address")],
    gate: r[idx("gate")],
    alternate: r[idx("alternate")],
    locker: r[idx("locker")],
    type: normType(r[idx("type")]),
  }));
}

function wireUI() {
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.tab = btn.dataset.tab;
      render();
    });
  });

  const search = document.querySelector("#search");
  search.addEventListener("input", () => {
    state.q = search.value;
    render();
  });

  document.querySelector("#list").addEventListener("click", e => {
    const t = e.target;
    if (t.dataset.copy) {
      navigator.clipboard.writeText(t.dataset.copy);
    }
  });
}

async function boot() {
  wireUI();
  await loadData();
  render();
}

boot();
