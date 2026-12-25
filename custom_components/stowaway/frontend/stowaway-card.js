/* Stowaway card for Home Assistant dashboards.
 *
 *   type: custom:stowaway-card
 *   title: Stowaway          optional; "" hides it
 *   devices: [<device id>]   optional; leave out for every app
 *   hide_asleep: false       only list apps that are awake (or need attention)
 *   warn_above: 80           mark CPU and GPU use from this percentage
 *
 * Entities are found through the entity registry (integration, device and translation key), so
 * renaming them in Home Assistant doesn't break the card.
 */
const GPUS = [["gpu_intel", "Intel GPU"], ["gpu_nvidia", "NVIDIA GPU"], ["gpu_amd", "AMD GPU"], ["gpu_other", "GPU"]];
const GONE = ["unavailable", "unknown"];
const ASLEEP = ["sleeping", "stopped"];
const DOT = { sleeping: "off", stopped: "off", failed: "bad", starting: "move", stopping: "move", updating: "move", maintenance: "move" };

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (st) => (st && !GONE.includes(st.state) && !isNaN(st.state) ? Number(st.state) : null);
const memText = (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);
const webLink = (u) => (/^https?:\/\//i.test(u || "") ? u : null);

const CSS = `
  :host { display: block; container-type: inline-size; }
  ha-card { padding: 16px; box-sizing: border-box; height: 100%; }
  header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 16px; margin-bottom: 4px; }
  h2 { margin: 0; font-size: var(--ha-card-header-font-size, 1.25rem); font-weight: 500; line-height: 1.4; color: var(--ha-card-header-color, var(--primary-text-color)); }
  .sum, .sub, .lab, .note, .empty { color: var(--secondary-text-color); font-size: .8125rem; line-height: 1.4; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center; padding: 10px 0; border-top: 1px solid var(--divider-color); }
  .rows > .row:first-child { border-top: 0; }
  .name { font-weight: 500; color: var(--primary-text-color); text-decoration: none; overflow-wrap: anywhere; }
  a.name:hover { text-decoration: underline; }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; text-align: start; }
  button:focus-visible, a:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 4px; }
  button:disabled { cursor: default; opacity: .6; }
  .sub { display: flex; align-items: center; gap: 6px; }
  .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--success-color, #43a047); }
  .dot.off { background: var(--disabled-color, #9e9e9e); }
  .dot.bad { background: var(--error-color, #db4437); }
  .dot.wait { background: var(--warning-color, #ffa600); }
  .dot.move { background: var(--info-color, #039be5); }
  .act { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
  .pill { padding: 6px 12px; border-radius: 999px; font-size: .8125rem; font-weight: 500; line-height: 1.3; white-space: nowrap; border: 1px solid var(--divider-color); color: var(--primary-text-color); }
  .pill.main { border-color: transparent; background: var(--primary-color); color: var(--text-primary-color, #fff); }
  .prog { min-width: 96px; font-size: .8125rem; color: var(--primary-text-color); }
  .sw { position: relative; flex: none; width: 40px; height: 24px; border-radius: 12px; background: var(--disabled-color, #9e9e9e); transition: background .15s; }
  .sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .15s; }
  .sw[aria-checked="true"] { background: var(--primary-color); }
  .sw[aria-checked="true"]::after { transform: translateX(16px); }
  .use { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 8px 16px; align-items: start; }
  .use:empty, .note:empty { display: none; }
  .use button { display: block; min-width: 0; }
  .use .lab { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .top { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
  .val { font-size: .8125rem; color: var(--primary-text-color); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .val ha-icon { --mdc-icon-size: 14px; color: var(--warning-color, #ffa600); margin-inline-end: 3px; }
  .bar { display: block; height: 6px; margin-top: 4px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--primary-color) 18%, transparent); }
  .bar i { display: block; height: 100%; border-radius: 0 3px 3px 0; background: var(--primary-color); transition: width .4s; }
  .hot .bar { background: color-mix(in srgb, var(--warning-color, #ffa600) 22%, transparent); }
  .hot .bar i { background: var(--warning-color, #ffa600); }
  .note { grid-column: 1 / -1; }
  .empty { padding: 12px 0; }
  @container (min-width: 620px) {
    .row { grid-template-columns: minmax(130px, 1fr) minmax(0, 2fr) minmax(150px, auto); }
    .use { grid-column: 2; grid-row: 1; }
    .act { grid-column: 3; }
  }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;

const makeCard = () => class StowawayCard extends HTMLElement {
  static getStubConfig() {
    return { title: "Stowaway" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "devices", selector: { device: { multiple: true, filter: { integration: "stowaway" } } } },
        { name: "hide_asleep", selector: { boolean: {} } },
        { name: "warn_above", selector: { number: { min: 1, max: 100, unit_of_measurement: "%", mode: "box" } } },
      ],
      computeLabel: (s) => ({ title: "Title", devices: "Apps", hide_asleep: "Hide sleeping apps", warn_above: "Mark CPU and GPU use from" })[s.name],
      computeHelper: (s) => ({ devices: "Leave empty to show every app.", warn_above: "80% unless you change it. 100% CPU is one full core." })[s.name],
    };
  }

  setConfig(config) {
    if (config.devices && !Array.isArray(config.devices)) throw new Error("devices must be a list of device ids");
    const warn = Number(config.warn_above ?? 80);
    if (!(warn > 0)) throw new Error("warn_above must be a number above 0");
    this._config = { title: "Stowaway", ...config, warn };
    this._asking = this._asking || {};
    if (!this.shadowRoot) this._build();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._entities !== hass.entities || this._devices !== hass.devices) this._find();
    this._render();
  }

  getCardSize() {
    return 1 + (this._apps?.length || 3);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  _build() {
    this.attachShadow({ mode: "open" }).innerHTML =
      `<style>${CSS}</style><ha-card><header><h2></h2><span class="sum"></span></header><div class="rows"></div><div class="empty" hidden></div></ha-card>`;
    this._rows = new Map();
    this.shadowRoot.addEventListener("click", (e) => this._click(e));
  }

  /** Group Stowaway's entities by device: {device, ids: {cpu: "sensor.jellyfin_cpu", ...}}. */
  _find() {
    const { entities, devices } = this._hass;
    this._entities = entities;
    this._devices = devices;
    const byDevice = new Map();
    for (const e of Object.values(entities)) {
      if (e.platform !== "stowaway" || !e.device_id || !e.translation_key) continue;
      if (!byDevice.has(e.device_id)) byDevice.set(e.device_id, { id: e.device_id, ids: {} });
      byDevice.get(e.device_id).ids[e.translation_key] = e.entity_id;
    }
    const all = [...byDevice.values()];
    this._hubs = all.filter((d) => d.ids.apps_asleep || d.ids.memory_freed);
    this._apps = all.filter((d) => d.ids.status);
    for (const d of this._apps) {
      const dev = devices[d.id];
      d.name = dev?.name_by_user || dev?.name || d.ids.status;
    }
    this._apps.sort((a, b) => a.name.localeCompare(b.name));
  }

  _st(id) {
    return id ? this._hass.states[id] : undefined;
  }

  _shown() {
    const pick = this._config.devices;
    const apps = pick?.length ? this._apps.filter((a) => pick.includes(a.id)) : this._apps;
    if (!this._config.hide_asleep) return apps;
    return apps.filter((a) => {
      const upd = this._st(a.ids.update);
      return !ASLEEP.includes(this._st(a.ids.status)?.state) || upd?.state === "on" || upd?.attributes.in_progress;
    });
  }

  _render() {
    if (!this._hass || !this._config) return;
    const root = this.shadowRoot;
    const apps = this._shown();
    const reachable = this._apps.some((a) => (this._st(a.ids.status)?.state ?? "unavailable") !== "unavailable");
    this._put(root.querySelector("h2"), esc(this._config.title));
    this._put(root.querySelector(".sum"), reachable ? esc(this._summary()) : "");

    const rows = root.querySelector(".rows");
    const want = reachable ? apps : [];
    for (const [id, el] of this._rows) {
      if (!want.some((a) => a.id === id)) {
        el.remove();
        this._rows.delete(id);
      }
    }
    want.forEach((app, i) => {
      let el = this._rows.get(app.id);
      if (!el) {
        el = document.createElement("div");
        el.className = "row";
        el.dataset.id = app.id;
        el.innerHTML = `<div class="who"></div><div class="act"></div><div class="use"></div><div class="note"></div>`;
        this._rows.set(app.id, el);
      }
      if (rows.children[i] !== el) rows.insertBefore(el, rows.children[i] || null);
      this._row(el, app);
    });

    const empty = root.querySelector(".empty");
    empty.hidden = want.length > 0;
    empty.textContent = !this._apps.length
      ? "No apps yet. Let Stowaway manage a container, and it appears here."
      : !reachable
        ? "Home Assistant can't reach Stowaway right now, or needs a new token (see Settings → Devices & services)."
        : "Every app is asleep.";
  }

  /** Only touch what changed, so buttons keep their focus while the numbers move. */
  _put(el, html) {
    if (el._html !== html) el.innerHTML = el._html = html;
  }

  _summary() {
    const parts = [];
    const managed = this._apps.filter((a) => a.ids.awake);
    if (managed.length) {
      const awake = managed.filter((a) => this._st(a.ids.awake)?.state === "on").length;
      parts.push(`${awake} of ${managed.length} awake`);
    }
    const freed = this._hubs.reduce((sum, h) => sum + (this._mem(this._st(h.ids.memory_freed)) || 0), 0);
    if (freed > 0) parts.push(`${memText(freed)} freed`);
    const waiting = this._apps.filter((a) => this._updateWaiting(a)).length;
    if (waiting) parts.push(`${waiting} update${waiting > 1 ? "s" : ""}`);
    return parts.join(" · ");
  }

  /** In MB, also when the entity's unit was changed in Home Assistant. */
  _mem(st) {
    const v = num(st);
    if (v === null) return null;
    const f = { B: 1e-6, kB: 1e-3, KB: 1e-3, KiB: 1024 / 1e6, MB: 1, MiB: 1.048576, GB: 1000, GiB: 1073.741824 };
    return v * (f[st.attributes.unit_of_measurement] ?? 1);
  }

  _updateWaiting(app) {
    const u = this._st(app.ids.update);
    return u ? u.state === "on" : this._st(app.ids.update_available)?.state === "on";
  }

  _inUse(app) {
    const st = this._st(app.ids.status);
    return st?.state === "running" && (st.attributes.label === "In Use" || this._st(app.ids.busy)?.state === "on");
  }

  _row(el, app) {
    const { ids } = app;
    const st = this._st(ids.status);
    const state = st?.state ?? "unavailable";
    const a = st?.attributes || {};
    const [who, act, use, note] = el.children;

    const label = a.label || this._hass.formatEntityState?.(st) || state;
    const dot = DOT[state] || (state !== "running" ? "off" : /^(In Use|Kept awake|Running)/.test(label) ? "" : "wait");
    const link = webLink(a.link);
    this._put(who,
      (link
        ? `<a class="name" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(app.name)}</a>`
        : `<span class="name">${esc(app.name)}</span>`) +
      `<button class="sub" data-do="info" data-key="status"><span class="dot ${dot}"></span>${esc(label)}</button>`);

    this._put(act, this._actions(app));
    this._put(use, state === "running" ? this._usage(app) : "");
    const upd = this._st(ids.update);
    this._put(note, upd?.attributes.failed_before ? esc(upd.attributes.release_summary) : "");
  }

  _actions(app) {
    const { ids } = app;
    const upd = this._st(ids.update);
    const sw = this._st(ids.awake);
    const ask = this._asking[app.id];
    if (ask) {
      const words = ask === "install" ? "Update and restart" : "Put to sleep";
      return `<span class="sub">In use.</span><button class="pill main" data-do="yes">${words}</button><button class="pill" data-do="no">Cancel</button>`;
    }
    let html = "";
    if (upd?.attributes.in_progress) {
      const p = upd.attributes.update_percentage;
      const phase = upd.attributes.phase || "updating";
      const text = phase.charAt(0).toUpperCase() + phase.slice(1);
      html += `<span class="prog" role="status">${esc(text)}${p == null ? "…" : ` ${Math.round(p)}%<span class="bar"><i style="width:${Math.min(100, Math.max(0, p))}%"></i></span>`}</span>`;
    } else if (upd?.state === "on") {
      html += `<button class="pill main" data-do="install" aria-label="Update ${esc(app.name)}">Update</button>`;
    } else if (this._updateWaiting(app)) {
      html += `<span class="lab">Update available</span>`;       // Stowaway older than 1.9 can't install it from here
    }
    if (sw && !GONE.includes(sw.state)) {
      const busy = upd?.attributes.in_progress ? " disabled" : "";
      html += `<button class="sw" role="switch" aria-checked="${sw.state === "on"}" aria-label="${esc(app.name)} awake" data-do="toggle"${busy}></button>`;
    }
    return html;
  }

  _usage(app) {
    const meter = (key, label) => {
      const st = this._st(app.ids[key]);
      if (!st || st.state === "unavailable") return "";
      const v = num(st);
      const hot = v !== null && v >= this._config.warn;
      const digits = key === "cpu" && v !== null && v < 10 ? 1 : 0;
      const hint = [hot && `At or above ${this._config.warn}%`, st.attributes.shared && "The whole card's use, shared with other containers"].filter(Boolean).join(". ");
      return `<button class="${hot ? "hot" : ""}" data-do="info" data-key="${key}" title="${esc(hint)}">` +
        `<span class="top"><span class="lab">${label}${st.attributes.shared ? " (shared)" : ""}</span>` +
        `<span class="val">${hot ? '<ha-icon icon="mdi:alert"></ha-icon>' : ""}${v === null ? "–" : `${v.toFixed(digits)}%`}</span></span>` +
        `<span class="bar"><i style="width:${Math.min(100, Math.max(0, v ?? 0))}%"></i></span></button>`;
    };
    const mem = this._mem(this._st(app.ids.memory));
    return meter("cpu", "CPU") + GPUS.map(([key, label]) => meter(key, label)).join("") +
      (mem === null ? "" : `<button data-do="info" data-key="memory"><span class="top"><span class="lab">Memory</span><span class="val">${memText(mem)}</span></span></button>`);
  }

  _click(e) {
    const btn = e.target.closest?.("[data-do]");
    const app = btn && this._apps.find((a) => a.id === btn.closest(".row")?.dataset.id);
    if (!app) return;
    const { do: what, key } = btn.dataset;
    if (what === "info") {
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: app.ids[key] } }));
      return;
    }
    const asked = this._asking[app.id];
    delete this._asking[app.id];
    if (what === "yes") this._run(app, asked);
    else if (what === "install" || what === "toggle") {
      const wakes = what === "toggle" && this._st(app.ids.awake)?.state !== "on";
      if (!wakes && this._inUse(app)) this._asking[app.id] = what;      // both would interrupt someone
      else this._run(app, what);
    }
    this._render();
    this.shadowRoot.querySelector(`.row[data-id="${app.id}"] .act button`)?.focus();
  }

  _run(app, what) {
    const on = this._st(app.ids.awake)?.state === "on";
    const call = what === "install"
      ? this._hass.callService("update", "install", {}, { entity_id: app.ids.update })
      : this._hass.callService("switch", on ? "turn_off" : "turn_on", {}, { entity_id: app.ids.awake });
    call?.catch?.(() => {});        // Home Assistant shows the error itself
  }
};

/* This file can load before Home Assistant's own code, which then replaces the browser's element
 * registry (and HTMLElement), and a card defined before that is lost: "Custom element doesn't
 * exist". So wait for Home Assistant, and only then make the class and define it. */
async function define() {
  for (let i = 0; i < 600 && !window.customElements.get("home-assistant"); i++) {
    await new Promise((done) => setTimeout(done, 50));
  }
  if (!window.customElements.get("stowaway-card")) window.customElements.define("stowaway-card", makeCard());
}
define();

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "stowaway-card")) {
  window.customCards.push({
    type: "stowaway-card",
    name: "Stowaway",
    description: "Your apps with their CPU, GPU and memory use. Wake, sleep and update them.",
    preview: true,
    documentationURL: "https://github.com/Sat32blk/Stowaway-homeassistant#dashboard-card",
  });
}
