// app.js — clean + fast (keeps your style.css)
// Data source: ./data.csv

const $ = (s) => document.querySelector(s);

const state = {
  rows: [],
  filtered: [],
  q: "",
  tab: "all",
  open: new Set(),
};

function normType(t) {
  const v = String(t || "").trim().toLowerCase();
  if (["apartment","apartments","apt","apts"].includes(v)) return "apartment";
  if (["business","commercial","hotel","venue","hoa"].includes(v)) return "business";
  return "residential";
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#39;");
}

// Robust CSV parser (handles quotes)
function parseCSV(text) {
  const out = [];
  let row = [];
  let field = "";
  let inQ = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];

    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
      continue;
    }

    if (c === '"') { inQ = true; continue; }
    if (c === ",") { row.push(field); field = ""; continue; }
    if (c === "\n") { row.push(field); out.push(row); row = []; field = ""; continue; }
    if (c === "\r") continue;
    field += c;
  }

  row.push(field);
  if (row.some(x => String(x).trim() !== "")) out.push(row);
  while (out.length && out[out.length - 1].every(x => String(x).trim() === "")) out.pop();
  return out;
}

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 1200);
}

async function copyText(value) {
  value = String(value || "").trim();
  if (!value) return;

  try {
    await navigator.clipboard.writeText(value);
    toast(`Copied: ${value}`);
  } catch {
    // iOS fallback
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { document.execCommand("copy"); toast(`Copied: ${value}`); }
    catch { toast("Copy failed"); }
    ta.remove();
  }
}

function setNetBadge() {
  const b = $("#netBadge");
  const on = navigator.onLine;
  b.textContent = on ? "Online" : "Offline";
  b.classList.toggle("badge-online", on);
  b.classList.toggle("badge-offline", !on);
}

function loadOpen() {
  try {
    const raw = localStorage.getItem("gc_open");
    if (!raw) return;
    const arr = JSON.parse(raw);
    state.open = new Set(Array.isArray(arr) ? arr : []);
  } catch {}
}
function saveOpen() {
  try { localStorage.setItem("gc_open", JSON.stringify([...state.open])); } catch {}
}

function rowMatches(r, q) {
  if (!q) return true;
  const hay = [
    r.community, r.address, r.neighborhood, r.city, r.description,
    r.gate, r.alternate, r.locker, r.apartment, r.business
  ].join(" ").toLowerCase();
  return hay.includes(q);
}

function applyFilters() {
  const q = state.q.trim().toLowerCase();
  const tab = state.tab;

  let out = state.rows.filter(r => rowMatches(r, q));
  if (tab !== "all") out = out.filter(r => r.type === tab);
  state.filtered = out;
}

function groupByCommunity(rows) {
  const map = new Map();
  for (const r of rows) {
    const key = (r.community || "Unsorted").trim() || "Unsorted";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  const groups = [...map.entries()].map(([community, items]) => ({ community, items }));
  groups.sort((a,b) => a.community.localeCompare(b.community));
  for (const g of groups) g.items.sort((a,b) => (a.address||"").localeCompare(b.address||""));
  return groups;
}

function typeTag(type) {
  if (type === "apartment") return `<span class="tag tag-apts">Apartment</span>`;
  if (type === "business") return `<span class="tag tag-biz">Business</span>`;
  return `<span class="tag tag-res">Residential</span>`;
}

function render() {
  applyFilters();

  const total = state.rows.length;
  const shown = state.filtered.length;
  const groups = groupByCommunity(state.filtered);

  $("#summary").innerHTML = `
    <span><strong>${shown}</strong> shown</span>
    <span class="dot">•</span>
    <span><strong>${groups.length}</strong> groups</span>
    <span class="dot">•</span>
    <span><strong>${total}</strong> total</span>
  `;

  if (!groups.length) {
    $("#list").innerHTML = `
      <div class="empty">
        <div class="empty-title">No matches</div>
        <div class="meta">Try a different search or switch tabs.</div>
      </div>`;
    return;
  }

  $("#list").innerHTML = groups.map(g => {
    const open = state.open.has(g.community);
    const chev = open ? "▾" : "▸";

    const body = open ? `
      <div class="group-body">
        ${g.items.map(r => {
          const chips = [
            r.gate ? {label:"Gate", value:r.gate} : null,
            r.alternate ? {label:"Alt", value:r.alternate} : null,
            r.locker ? {label:"Locker", value:r.locker} : null,
          ].filter(Boolean).map(c => `
            <button class="chip" type="button" data-copy="${escapeHtml(c.value)}">
              <span class="chip-label">${escapeHtml(c.label)}</span>
              <span class="chip-value">${escapeHtml(c.value)}</span>
            </button>
          `).join("");

          const meta = [r.neighborhood, r.city].filter(Boolean).join(" • ");
          const extraTags = [
            r.apartment ? `<span class="tag tag-apts">${escapeHtml(r.apartment)}</span>` : "",
            r.business ? `<span class="tag tag-biz">${escapeHtml(r.business)}</span>` : "",
          ].join("");

          return `
            <div class="card">
              <div class="addr">${escapeHtml(r.address || "")}</div>
              ${meta ? `<div class="meta">${escapeHtml(meta)}</div>` : ""}
              <div class="codes">${chips || '<span class="meta">No codes</span>'}</div>
              <div class="tag-row">
                ${typeTag(r.type)}
                ${extraTags}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    ` : "";

    return `
      <section class="group">
        <button class="group-header" type="button" data-toggle="${escapeHtml(g.community)}" aria-expanded="${open}">
          <span class="group-title">
            <span class="chev" aria-hidden="true">${chev}</span>
            <span>${escapeHtml(g.community)}</span>
          </span>
          <span class="group-count">${g.items.length}</span>
        </button>
        ${body}
      </section>
    `;
  }).join("");
}

async function loadData() {
  const res = await fetch(`./data.csv?v=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load data.csv (${res.status})`);

  const table = parseCSV(await res.text());
  const header = table[0].map(h => String(h||"").trim().toLowerCase());

  const idx = (name) => header.indexOf(name);
  const required = ["community","description","region","address","gate","alternate","locker","apartment","business","type","neighborhood","city"];
  const missing = required.filter(c => idx(c) === -1);
  if (missing.length) throw new Error(`CSV missing columns: ${missing.join(", ")}`);

  const rows = [];
  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const get = (c) => String(r[idx(c)] ?? "").trim();

    const row = {
      community: get("community"),
      description: get("description"),
      region: get("region"),
      address: get("address"),
      gate: get("gate"),
      alternate: get("alternate"),
      locker: get("locker"),
      apartment: get("apartment"),
      business: get("business"),
      type: normType(get("type")),
      neighborhood: get("neighborhood"),
      city: get("city"),
    };

    if (!row.community && !row.address) continue;
    rows.push(row);
  }

  state.rows = rows;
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

  const q = $("#q");
  q.addEventListener("input", () => { state.q = q.value || ""; render(); });

  $("#clearBtn").addEventListener("click", () => {
    q.value = ""; state.q = ""; render(); q.focus();
  });

  $("#list").addEventListener("click", (e) => {
    const t = e.target.closest("[data-toggle],[data-copy]");
    if (!t) return;

    if (t.dataset.toggle) {
      const key = t.dataset.toggle;
      state.open.has(key) ? state.open.delete(key) : state.open.add(key);
      saveOpen();
      render();
      return;
    }
    if (t.dataset.copy) copyText(t.dataset.copy);
  });
}

async function boot() {
  setNetBadge();
  addEventListener("online", setNetBadge);
  addEventListener("offline", setNetBadge);

  loadOpen();
  wireUI();

  try {
    await loadData();
    render();
  } catch (err) {
    console.error(err);
    $("#summary").textContent = "Error loading data";
    $("#list").innerHTML = `
      <div class="empty">
        <div class="empty-title">Data load failed</div>
        <div class="meta">${escapeHtml(err.message || String(err))}</div>
      </div>`;
  }

  if ("serviceWorker" in navigator) {
    try { await navigator.serviceWorker.register("./service-worker.js"); }
    catch (e) { console.warn("SW register failed", e); }
  }
}

boot();
