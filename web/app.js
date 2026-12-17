/* KD-DevTools NUI · Koma Development · MIT */
(() => {
'use strict'

const D = window.KD_DATA
const IN_GAME = typeof window.GetParentResourceName === 'function'
const RES = IN_GAME ? window.GetParentResourceName() : 'kd_devtools'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const num = (n, d = 2) => (typeof n === 'number' && isFinite(n) ? n.toFixed(d) : '—')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

const store = {
  get(k, d) { try { const v = localStorage.getItem('kddev:' + k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k, v) { try { localStorage.setItem('kddev:' + k, JSON.stringify(v)) } catch {} },
}

// ───────────────────────────────────────────────────────────── state
const S = {
  tab: store.get('tab', 'home'), sub: store.get('sub', {}),
  visible: false, focused: false, clean: false, crosshair: false, hints: [],
  cfg: { openKey: 'F10', luaConsole: true, resourceControl: true, version: '1.0.0' },
  live: null,
  clip: store.get('clip', []),
  settings: Object.assign({ side: 'right', hideOnRelease: true, scale: 1 }, store.get('settings', {})),
  freecam: { active: false, speed: 1, fov: 50, roll: 0, smooth: true, hideHud: true, freezePed: true, keys: [], duration: 8, loop: false, importText: '' },
  pos: { input: '', ground: false, feet: false, heading: '', locName: '', locs: [] },
  insp: { active: false, sel: null, live: null, alpha: 255, heading: '' },
  placer: { active: false, model: '', list: [], current: null, cur: null, mode: 'move', follow: false, posStep: 0.05, rotStep: 5, cat: Object.keys(D.props)[0], recent: [], sets: [], setName: '' },
  zones: { active: false, shape: 'poly', points: [], minZ: null, maxZ: null, zLocked: false, box: { size: { x: 4, y: 4, z: 3 }, rot: 0, center: null }, sphere: { radius: 3, center: null }, name: 'my_zone', inside: false, saved: [] },
  anim: { target: 'self', dict: 'missfam4', name: 'base', flag: 49, blendIn: 8, blendOut: -8, duration: -1, rate: 1, search: '', pedModel: 'mp_m_freemode_01', testPed: false, time: null, favs: store.get('animFavs', []), scSearch: '' },
  prop: { model: 'prop_cs_burger_01', bone: 57005, x: 0.13, y: 0.05, z: 0.02, rx: -50, ry: 16, rz: 60, attached: false },
  fx: {
    asset: 'core', name: 'exp_grd_grenade_smoke', scale: 1, looped: false, where: 'front', color: '#ff6a3d', loops: 0,
    marker: { enabled: false, type: 1, sx: 1, sy: 1, sz: 0.5, color: '#ff6a3d', a: 160, bob: false, face: false, spin: false, where: 'self', rx: 0, offsetZ: 0 },
    sound: { name: 'SELECT', set: 'HUD_FRONTEND_DEFAULT_SOUNDSET' }, tc: { name: 'NG_filmic01', strength: 1 }, sfxLoop: true,
  },
  veh: { model: '', warp: true, replace: true, maxed: false, plate: 'KD DEV', recent: [], color: '#ff6a3d', handling: null, hsearch: '' },
  world: { h: 12, m: 0, veh: 1, ped: 1, radius: 50, state: {} },
  self: { weapon: 'WEAPON_PISTOL', model: 'mp_m_freemode_01' },
  ov: { hud: false, labels: false, labelTypes: { CVehicle: true, CPed: true, CObject: false }, labelRange: 25, controls: false, pressed: [] },
  code: { src: store.get('console', '-- ped, veh, coords and selected are ready to use\nprint(coords)\nreturn GetEntityModel(ped)'), out: '', ok: true, ms: 0, ran: false, hist: store.get('consoleHist', []) },
  scaffold: { name: 'my_script', author: 'Koma Development', fw: 'standalone', client: true, server: true, config: true, nui: false, locales: false, sql: false, open: 'fxmanifest.lua' },
  server: { info: null, list: null, q: '', onlyStarted: false },
  util: { hash: 'adder', conv: 'vector3(195.17, -933.77, 29.7)', color: '#ff6a3d', notes: store.get('notes', '') },
}

const get = p => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), S)
const set = (p, v) => {
  const ks = p.split('.'); const last = ks.pop()
  const o = ks.reduce((o, k) => (o[k] == null ? (o[k] = {}) : o[k]), S)
  o[last] = v
}

// ───────────────────────────────────────────────────────────── NUI bridge
async function post(name, body) {
  if (!IN_GAME) return MOCK.post(name, body || {})
  try {
    const r = await fetch(`https://${RES}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    return await r.json()
  } catch (e) { return { ok: false, err: String(e) } }
}

async function api(fn, args = {}, quiet = false) {
  const r = await post('api', { fn, args })
  if (!r || !r.ok) {
    if (!quiet) toast((r && r.err) || 'Something went wrong', 'error')
    throw new Error(r && r.err)
  }
  return r.data
}
const call = (fn, args, after) => api(fn, args).then(d => { if (after) after(d); return d }).catch(() => {})

// ───────────────────────────────────────────────────────────── icons
const ICONS = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  video: '<path d="m22 8-6 4 6 4z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  zone: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" stroke-dasharray="3 2.2"/><circle cx="12" cy="12" r="1.6"/>',
  anim: '<circle cx="13.5" cy="4.5" r="2"/><path d="M8 21l2.5-5.5L13 17v4M10.5 15.5l1.5-6 3.5 2 2.5 2.5M12 9.5 8.5 11 7 14"/>',
  spark: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  car: '<path d="M3 17v-4l2.2-5.2A2 2 0 0 1 7 6.5h10a2 2 0 0 1 1.8 1.3L21 13v4"/><path d="M3 13h18"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  code: '<path d="m8 6-6 6 6 6M16 6l6 6-6 6"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  tp: '<path d="M7 17 17 7M8 7h9v9"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v6h8V3M7 21v-7h10v7"/>',
  target: '<circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
}
const I = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`

// ───────────────────────────────────────────────────────────── ui helpers
const attrs = d => (d ? Object.entries(d).map(([k, v]) => `data-${k}="${esc(typeof v === 'object' ? JSON.stringify(v) : v)}"`).join(' ') : '')
const sec = (title, body, right = '') => `<section class="sec"><div class="sec-title"><span>${title}</span><span class="h-px flex-1 bg-line"></span>${right}</div>${body}</section>`
const btn = (label, act, o = {}) => `<button class="btn ${o.cls || ''}" data-act="${act}" ${attrs(o.data)} ${o.title ? `title="${esc(o.title)}"` : ''}>${o.icon ? I(o.icon) : ''}${label}</button>`
const apiBtn = (label, fn, args, o = {}) => btn(label, 'api', { ...o, data: { fn, args: args || {}, then: o.then || '' } })
const chip = (label, act, data, on = false) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" ${attrs(data)}>${label}</button>`
const inp = (model, o = {}) => {
  const v = o.value !== undefined ? o.value : get(model)
  return `<input class="input ${o.mono ? 'mono' : ''} ${o.cls || ''}" data-model="${model}" value="${esc(v ?? '')}" ${o.type ? `type="${o.type}"` : ''} ${o.step ? `step="${o.step}"` : ''} ${o.type === 'number' ? 'data-num' : ''} placeholder="${esc(o.ph || '')}" ${o.on ? `data-on="${o.on}"` : ''} ${o.instant ? 'data-instant' : ''} ${o.list ? `list="${o.list}"` : ''} ${o.enter ? `data-enter="${o.enter}"` : ''} spellcheck="false" autocomplete="off">`
}
const field = (label, html, cls = '') => `<label class="block ${cls}"><span class="label">${label}</span>${html}</label>`
const tgl = (model, label, on, desc = '') => `<div class="tgl ${get(model) ? 'on' : ''}" data-act="tgl" data-model="${model}" ${on ? `data-on="${on}"` : ''}><div class="min-w-0"><div class="text-[12.5px] text-fg">${label}</div>${desc ? `<div class="text-[11px] text-faint">${desc}</div>` : ''}</div><span class="sw"></span></div>`
const seg = (model, opts, on, isNum) => `<div class="seg">${opts.map(([v, l]) => `<button class="${get(model) === v ? 'on' : ''}" data-act="seg" data-model="${model}" data-v="${esc(v)}" ${isNum ? 'data-num' : ''} ${on ? `data-on="${on}"` : ''}>${l}</button>`).join('')}</div>`
const range = (model, min, max, step, label, on) => `<div><div class="mb-1 flex justify-between text-[11px]"><span class="text-muted">${label}</span><span class="font-mono text-fg" data-rv="${model}">${get(model)}</span></div><input type="range" min="${min}" max="${max}" step="${step}" value="${get(model)}" data-model="${model}" data-num ${on ? `data-on="${on}"` : ''} data-instant></div>`
const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`
const liveKv = (k, key) => `<div class="kv"><span>${k}</span><span data-live="${key}">—</span></div>`
const keys = list => `<div class="grid grid-cols-2 gap-x-4 gap-y-1.5">${list.map(([k, d]) => `<div class="flex items-center justify-between gap-2 text-[11.5px]"><span class="text-faint">${d}</span><span class="kbd">${k}</span></div>`).join('')}</div>`
const empty = (text, icon = 'target') => `<div class="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-7 text-center text-[12px] text-faint">${I(icon, 'h-5 w-5 text-white/20')}${text}</div>`
/* tailwind safelist: bg-accent/15 text-accent bg-warn/15 text-warn bg-ok/15 text-ok */
const badge = (t, color = 'accent') => `<span class="badge bg-${color}/15 text-${color}">${esc(t)}</span>`
const datalist = (id, items) => `<datalist id="${id}">${items.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`

// ───────────────────────────────────────────────────────────── copy + toasts
function copyText(text) {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'; ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  let ok = false
  try { ok = document.execCommand('copy') } catch {}
  ta.remove()
  return ok
}

function doCopy(text, label = 'Text') {
  const ok = copyText(text)
  S.clip.unshift({ text, label, t: Date.now() })
  S.clip = S.clip.slice(0, 60)
  store.set('clip', S.clip)
  toast(ok ? `Copied: ${label}` : `${label} saved to Utilities → Clipboard`, ok ? 'ok' : 'info')
  if (S.tab === 'home' || (S.tab === 'utils' && sub() === 'clip')) render()
}

function toast(msg, kind = 'info') {
  const color = { ok: 'bg-ok', error: 'bg-danger', info: 'bg-accent', warn: 'bg-warn' }[kind] || 'bg-accent'
  const el = document.createElement('div')
  el.className = 'toast'
  el.innerHTML = `<span class="h-2 w-2 shrink-0 rounded-full ${color}"></span><span>${esc(msg)}</span>`
  $('#toasts').appendChild(el)
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0' }, 2600)
  setTimeout(() => el.remove(), 2950)
}

// ───────────────────────────────────────────────────────────── coords helpers
const parseNums = s => (String(s).match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
function fmtCoords(fmt, x, y, z, h = 0) {
  const F = n => n.toFixed(2)
  switch (fmt) {
    case 'vec3': return `vec3(${F(x)}, ${F(y)}, ${F(z)})`
    case 'vec4': return `vec4(${F(x)}, ${F(y)}, ${F(z)}, ${F(h)})`
    case 'vector3': return `vector3(${F(x)}, ${F(y)}, ${F(z)})`
    case 'vector4': return `vector4(${F(x)}, ${F(y)}, ${F(z)}, ${F(h)})`
    case 'table': return `{ x = ${F(x)}, y = ${F(y)}, z = ${F(z)}, w = ${F(h)} }`
    case 'json': return `{"x": ${F(x)}, "y": ${F(y)}, "z": ${F(z)}, "w": ${F(h)}}`
    case 'js': return `{ x: ${F(x)}, y: ${F(y)}, z: ${F(z)}, w: ${F(h)} }`
    case 'heading': return F(h)
    default: return `${F(x)}, ${F(y)}, ${F(z)}`
  }
}
const FORMATS = ['vec3', 'vec4', 'vector3', 'vector4', 'table', 'json', 'plain', 'heading']

function joaat(str) {
  const s = String(str).toLowerCase()
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h + s.charCodeAt(i)) >>> 0
    h = (h + (h << 10)) >>> 0
    h = (h ^ (h >>> 6)) >>> 0
  }
  h = (h + (h << 3)) >>> 0
  h = (h ^ (h >>> 11)) >>> 0
  h = (h + (h << 15)) >>> 0
  return h
}

// ───────────────────────────────────────────────────────────── tabs
const TABS = [
  ['home', 'Home', 'home', 'Your position, quick tools and recent copies.'],
  ['freecam', 'Freecam', 'video', 'Fly the camera freely, copy camera code and record camera paths.'],
  ['position', 'Position', 'pin', 'Coordinates in every format, teleports and saved locations.'],
  ['inspector', 'Entity inspector', 'scan', 'Aim at anything and click it to see everything about it.'],
  ['placer', 'Prop placer', 'box', 'Spawn props, line them up and export them as code.'],
  ['zones', 'Zone builder', 'zone', 'Draw poly, box and sphere zones and export them for ox_lib, ox_target or PolyZone.'],
  ['anim', 'Animations', 'anim', 'Test animations, scenarios and walk styles, and attach props to bones.'],
  ['fx', 'Effects', 'spark', 'Particles, markers, sounds, timecycles and screen effects.'],
  ['vehicle', 'Vehicle', 'car', 'Spawn and fix vehicles, read live stats and tune handling.'],
  ['world', 'World & self', 'globe', 'Time, weather and traffic for you only, plus god mode, noclip and more.'],
  ['debug', 'Overlays', 'layers', 'Coords HUD, entity labels and a control finder.'],
  ['code', 'Code', 'code', 'Lua console, snippets and a new-resource generator.'],
  ['server', 'Server', 'server', 'Server info and resource restarts.'],
  ['utils', 'Utilities', 'wrench', 'Hash calculator, coords converter, colours, clipboard and notes.'],
]
const SUBS = {
  anim: [['anims', 'Animations'], ['scenarios', 'Scenarios'], ['walk', 'Walk styles'], ['props', 'Prop attach']],
  fx: [['ptfx', 'Particles'], ['markers', 'Markers'], ['sounds', 'Sounds'], ['tc', 'Timecycle'], ['screen', 'Screen FX']],
  vehicle: [['spawn', 'Spawn'], ['current', 'Current'], ['handling', 'Handling']],
  world: [['world', 'World'], ['self', 'Self']],
  code: [['console', 'Lua console'], ['snippets', 'Snippets'], ['scaffold', 'New resource']],
  utils: [['hash', 'Hash'], ['convert', 'Converter'], ['color', 'Colour'], ['clip', 'Clipboard'], ['notes', 'Notes']],
}
const sub = () => S.sub[S.tab] || (SUBS[S.tab] ? SUBS[S.tab][0][0] : null)

const activeDot = id => ({
  freecam: S.freecam.active, inspector: S.insp.active, placer: S.placer.active, zones: S.zones.active,
  world: ['god', 'noclip', 'invisible', 'time', 'weather', 'density'].some(k => S.world.state && S.world.state[k]),
  debug: S.ov.hud || S.ov.labels || S.ov.controls, fx: S.fx.marker.enabled || S.fx.loops > 0,
}[id])

// ── HOME ───────────────────────────────────────────────────────
function vHome() {
  const tiles = [
    ['Freecam', 'video', 'freecam', S.freecam.active],
    ['Inspector', 'scan', 'inspector', S.insp.active],
    ['Prop placer', 'box', 'placer', S.placer.active],
    ['Noclip', 'bolt', 'noclip', S.world.state.noclip],
    ['God mode', 'star', 'god', S.world.state.god],
    ['Coords HUD', 'pin', 'hud', S.ov.hud],
    ['Entity labels', 'layers', 'labels', S.ov.labels],
    ['To waypoint', 'tp', 'waypoint', false],
    ['Go back', 'refresh', 'back', false],
    ['Fix vehicle', 'car', 'fix', false],
    ['Clear area', 'trash', 'clear', false],
    ['Copy aim point', 'target', 'aim', false],
  ]
  return sec('Position', `
    <div class="card">
      <div class="flex items-baseline justify-between">
        <div class="font-mono text-[17px] font-semibold tracking-tight text-fg" data-live="xyz">0.00, 0.00, 0.00</div>
        <div class="font-mono text-[12px] text-muted">H <span class="text-fg" data-live="h">0</span>°</div>
      </div>
      <div class="mt-1 flex items-center gap-2 text-[11.5px] text-faint"><span data-live="street">—</span><span class="text-white/15">·</span><span data-live="zone">—</span></div>
      <div class="mt-3 flex flex-wrap gap-1.5">${FORMATS.map(f => chip(f, 'api', { fn: 'pos.copy', args: { fmt: f } })).join('')}</div>
    </div>`) +
  sec('Quick tools', `<div class="grid grid-cols-3 gap-2">${tiles.map(([l, ic, k, on]) => `
    <button class="group relative flex h-[72px] flex-col items-start justify-between rounded-xl border ${on ? 'border-accent/50 bg-accent/10' : 'border-line bg-white/[0.025] hover:border-line-2 hover:bg-white/[0.05]'} p-3 text-left transition" data-act="quick" data-k="${k}">
      ${I(ic, `h-[18px] w-[18px] ${on ? 'text-accent' : 'text-muted group-hover:text-fg'}`)}
      <span class="text-[12px] font-medium ${on ? 'text-accent' : 'text-fg'}">${l}</span>
      ${on ? '<span class="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-accent"></span>' : ''}
    </button>`).join('')}</div>`) +
  sec('Recent copies', S.clip.length ? `<div class="flex flex-col gap-1">${S.clip.slice(0, 5).map((c, i) => clipRow(c, i)).join('')}</div>` : empty('Nothing copied yet. Everything you copy shows up here.', 'copy'),
    S.clip.length ? `<button class="btn btn-ghost btn-xs" data-act="tab" data-tab="utils" data-sub="clip">All</button>` : '')
}
const clipRow = (c, i) => `<div class="row-item group"><div class="min-w-0 flex-1"><div class="text-[11px] text-faint">${esc(c.label)}</div><div class="truncate font-mono text-[11.5px] text-muted">${esc(c.text.split('\n')[0])}</div></div><button class="btn btn-sm opacity-60 group-hover:opacity-100" data-act="reclip" data-i="${i}">${I('copy')}Copy</button></div>`

// ── FREECAM ───────────────────────────────────────────────────
function vFreecam() {
  const f = S.freecam
  return `
  <div class="card flex items-center gap-4 ${f.active ? 'border-accent/40 bg-accent/[0.06]' : ''}">
    <div class="grid h-11 w-11 place-items-center rounded-xl ${f.active ? 'bg-accent text-black' : 'bg-white/5 text-muted'}">${I('video', 'h-5 w-5')}</div>
    <div class="flex-1">
      <div class="text-[13px] font-semibold">${f.active ? 'Freecam is running' : 'Freecam is off'}</div>
      <div class="font-mono text-[11px] text-faint" data-live="cam">—</div>
    </div>
    ${btn(f.active ? 'Stop' : 'Start', 'freecamToggle', { cls: f.active ? '' : 'btn-primary', icon: f.active ? 'stop' : 'play' })}
  </div>
  ${sec('Camera', `<div class="grid gap-3">
    ${range('freecam.speed', 0.05, 20, 0.05, 'Speed', 'freecamSet')}
    ${range('freecam.fov', 5, 120, 1, 'Field of view', 'freecamSet')}
    ${range('freecam.roll', -45, 45, 0.5, 'Roll (dutch angle)', 'freecamSet')}
  </div>
  <div class="mt-2 grid grid-cols-1">
    ${tgl('freecam.smooth', 'Smooth movement', 'freecamSet', 'Eases movement and mouse look. Nice for clips.')}
    ${tgl('freecam.hideHud', 'Hide HUD & radar', 'freecamSet')}
    ${tgl('freecam.freezePed', 'Freeze my ped', 'freecamSet', 'Your ped stays where it is while you fly.')}
  </div>
  <div class="mt-2 flex gap-2">${apiBtn('Copy camera code', 'freecam.copy', {}, { icon: 'copy' })}${btn('Reset roll & FOV', 'freecamReset', { cls: 'btn-ghost' })}</div>`)}
  ${sec('Camera path', `
    <p class="mb-2 text-[11.5px] text-faint">Press <span class="kbd">B</span> in freecam to add a keyframe, then play the path back as a smooth camera move. Good for trailers and showcase videos.</p>
    ${f.keys.length ? `<div class="mb-2 flex flex-col gap-1">${f.keys.map((k, i) => `
      <div class="row-item"><span class="w-6 font-mono text-[11px] text-accent">#${i + 1}</span>
      <span class="flex-1 truncate font-mono text-[11px] text-muted">${num(k.pos.x, 1)}, ${num(k.pos.y, 1)}, ${num(k.pos.z, 1)} · fov ${num(k.fov, 0)}</span>
      ${apiBtn('Go', 'freecam.gotoKey', { index: i + 1 }, { cls: 'btn-sm btn-ghost' })}
      ${apiBtn('', 'freecam.removeKey', { index: i + 1 }, { cls: 'btn-sm btn-ghost', icon: 'trash', then: 'keys' })}</div>`).join('')}</div>` : empty('No keyframes yet', 'video')}
    <div class="mt-2 grid grid-cols-[1fr_auto] items-end gap-2">
      ${field('Duration (seconds)', inp('freecam.duration', { type: 'number', step: 0.5 }))}
      <div class="pb-0.5">${tgl('freecam.loop', 'Loop')}</div>
    </div>
    <div class="mt-2 flex flex-wrap gap-2">
      ${btn('Play path', 'freecamPlay', { cls: 'btn-primary', icon: 'play' })}
      ${apiBtn('Stop', 'freecam.stopPlay', {}, { icon: 'stop' })}
      ${apiBtn('Add keyframe', 'freecam.addKey', {}, { icon: 'plus', then: 'keys' })}
      ${apiBtn('Export', 'freecam.exportKeys', {}, { cls: 'btn-ghost', icon: 'copy' })}
      ${apiBtn('Clear', 'freecam.clearKeys', {}, { cls: 'btn-ghost', icon: 'trash', then: 'keys' })}
    </div>
    <div class="mt-2 flex gap-2">${inp('freecam.importText', { mono: true, ph: 'Paste an exported path (JSON) to import…' })}${btn('Import', 'freecamImport')}</div>`)}
  ${sec('Controls', keys([['W A S D', 'Move'], ['Q / E', 'Down / up'], ['Shift', 'Fast'], ['Alt / Ctrl', 'Slow'], ['Scroll', 'Speed'], ['C + Scroll', 'FOV'], ['G', 'Move ped here'], ['X', 'Copy camera'], ['B', 'Add keyframe'], ['H', 'Hide overlays']]))}`
}

// ── POSITION ──────────────────────────────────────────────────
function vPosition() {
  const p = S.pos
  return `
  <div class="card grid grid-cols-2 gap-x-6">
    ${liveKv('X', 'x')}${liveKv('Street', 'street')}
    ${liveKv('Y', 'y')}${liveKv('Zone', 'zone')}
    ${liveKv('Z', 'z')}${liveKv('Interior', 'interior')}
    ${liveKv('Heading', 'h')}${liveKv('Server id', 'sid')}
  </div>
  ${sec('Copy my position', `
    <div class="flex flex-wrap gap-1.5">${FORMATS.map(f => chip(f, 'posCopy', { fmt: f })).join('')}</div>
    <div class="mt-1">${tgl('pos.feet', 'Use feet height (z − 1)', null, 'For markers, props and peds placed on the ground.')}</div>`)}
  ${sec('Copy aim point', `<div class="flex flex-wrap gap-1.5">${['vec3', 'vector3', 'table', 'plain'].map(f => chip(f, 'api', { fn: 'pos.copyAim', args: { fmt: f } })).join('')}</div>
    <p class="mt-1.5 text-[11px] text-faint">Copies the point under the centre of the screen. Works in freecam too.</p>`)}
  ${sec('Teleport', `
    <div class="flex gap-2">${inp('pos.input', { mono: true, ph: 'Paste anything: vector3(1, 2, 3), 1 2 3, {x=…}', enter: 'posTp' })}${btn('Go', 'posTp', { cls: 'btn-primary', icon: 'tp' })}</div>
    <div class="mt-1">${tgl('pos.ground', 'Find the ground', null, 'Ignore Z and drop onto the ground.')}</div>
    <div class="mt-2 flex flex-wrap gap-2">${apiBtn('To waypoint', 'pos.waypoint', {}, { icon: 'pin' })}${apiBtn('Go back', 'pos.back', {}, { icon: 'refresh' })}
      <div class="ml-auto flex gap-2">${inp('pos.heading', { type: 'number', ph: 'Heading', cls: 'w-24', step: 1 })}${btn('Set', 'posHeading')}</div></div>`)}
  ${sec('Saved locations', `
    <div class="flex gap-2">${inp('pos.locName', { ph: 'Name this spot…', enter: 'locAdd' })}${btn('Save here', 'locAdd', { icon: 'save' })}</div>
    <div class="mt-2 flex flex-col gap-1">${p.locs.length ? p.locs.map((l, i) => `
      <div class="row-item group"><div class="min-w-0 flex-1"><div class="truncate text-[12.5px]">${esc(l.name)}</div><div class="truncate font-mono text-[10.5px] text-faint">${num(l.x)}, ${num(l.y)}, ${num(l.z)} · ${esc(l.street || '')}</div></div>
      ${apiBtn('', 'pos.tp', { x: l.x, y: l.y, z: l.z, h: l.h }, { cls: 'btn-sm btn-ghost', icon: 'tp', title: 'Teleport' })}
      ${btn('', 'copyText', { cls: 'btn-sm btn-ghost', icon: 'copy', data: { text: fmtCoords('vec4', l.x, l.y, l.z, l.h), label: l.name }, title: 'Copy vec4' })}
      ${apiBtn('', 'loc.remove', { index: i + 1 }, { cls: 'btn-sm btn-ghost', icon: 'trash', then: 'locs' })}</div>`).join('') : empty('No saved locations. They are stored on this PC.', 'pin')}</div>`)}
  ${sec('Places', `<div class="flex flex-wrap gap-1.5">${D.places.map(([n, x, y, z]) => chip(esc(n), 'api', { fn: 'pos.tp', args: { x, y, z } })).join('')}</div>`)}`
}

// ── INSPECTOR ─────────────────────────────────────────────────
function inspLive() {
  const l = S.insp.live
  if (!l || (!l.hover && !l.hit)) return `<div class="text-[11.5px] text-faint">${S.insp.active ? 'Aim at something…' : 'Turn on aim mode, then point at an entity.'}</div>`
  const h = l.hover, hit = l.hit
  return `${h ? `<div class="mb-2 flex items-center gap-2">${badge(h.type)}<span class="truncate font-mono text-[12.5px] text-fg">${esc(h.name || h.modelHex)}</span><span class="ml-auto font-mono text-[10.5px] text-faint">#${h.handle}</span></div>` : ''}
    ${hit ? `<div class="grid grid-cols-2 gap-x-6">${kv('Hit', `${num(hit.pos.x)}, ${num(hit.pos.y)}, ${num(hit.pos.z)}`)}${kv('Distance', num(hit.dist, 1) + ' m')}${kv('Normal', `${num(hit.normal.x)}, ${num(hit.normal.y)}, ${num(hit.normal.z)}`)}${kv('Material', hit.material)}</div>` : ''}`
}
function selKv(i) {
  const rows = [
    ['Model', esc(i.name || '—')], ['Hash', i.model], ['Hex', i.modelHex], ['Handle', i.handle],
    ['Coords', `${num(i.coords.x)}, ${num(i.coords.y)}, ${num(i.coords.z)}`], ['Heading', num(i.heading)],
    ['Rotation', `${num(i.rot.x, 1)}, ${num(i.rot.y, 1)}, ${num(i.rot.z, 1)}`], ['Size', `${num(i.size.x)} × ${num(i.size.y)} × ${num(i.size.z)}`],
    ['Health', `${i.health} / ${i.maxHealth}`], ['Distance', num(i.dist, 1) + ' m'],
    ['Net id', i.networked ? i.netId : 'local'], ['Owner', i.owner != null ? `${esc(i.ownerName)} (${i.owner})` : '—'],
    ['Script', esc(i.script || '—')], ['Interior', i.interior || '—'], ['LOD dist', i.lod], ['Alpha', i.alpha],
  ]
  if (i.type === 'Vehicle') rows.push(['Plate', esc(i.plate)], ['Label', esc(i.label)], ['Class', i.class], ['Engine / body', `${num(i.engine, 0)} / ${num(i.body, 0)}`])
  if (i.type === 'Ped') rows.push(['Player', i.isPlayer ? `${esc(i.playerName)} (${i.playerId})` : 'no'], ['Armour', i.armour], ['Gender', i.male ? 'male' : 'female'])
  const flags = [['Frozen', i.frozen], ['Mission', i.mission], ['Visible', i.visible], ['Collision', i.collision], ['Attached', i.attached]]
  return `<div class="grid grid-cols-2 gap-x-6">${rows.map(([k, v]) => kv(k, v)).join('')}</div>
    <div class="mt-2 flex flex-wrap gap-1.5">${flags.map(([k, v]) => `<span class="badge ${v ? 'bg-ok/15 text-ok' : 'bg-white/5 text-faint'}">${k}</span>`).join('')}</div>`
}
function vInspector() {
  const s = S.insp, i = s.sel
  return `
  <div class="flex flex-wrap items-center gap-2">
    ${btn(s.active ? 'Aim mode on' : 'Start aim mode', 'inspToggle', { cls: s.active ? 'on' : 'btn-primary', icon: 'scan' })}
    ${apiBtn('My ped', 'inspect.selectMine', { what: 'ped' }, { cls: 'btn-ghost', then: 'sel' })}
    ${apiBtn('My vehicle', 'inspect.selectMine', { what: 'vehicle' }, { cls: 'btn-ghost', then: 'sel' })}
  </div>
  <p class="mt-2 text-[11.5px] text-faint">Free the mouse with <span class="kbd">${esc(S.cfg.openKey)}</span>, aim, and <span class="kbd">LMB</span> to select. <span class="kbd">RMB</span> clears the selection.</p>
  ${sec('Under the crosshair', `<div class="card" id="insp-live">${inspLive()}</div>`)}
  ${sec('Selected', i ? `
    <div class="card">
      <div class="mb-2 flex items-center gap-2">${badge(i.type)}<span class="truncate text-[14px] font-semibold">${esc(i.name || i.modelHex)}</span></div>
      <div id="insp-sel">${selKv(i)}</div>
    </div>
    <div class="mt-3"><div class="label">Copy</div><div class="flex flex-wrap gap-1.5">${[['model', 'model name'], ['hash', 'hash'], ['hex', 'hex'], ['vec3', 'vec3'], ['vec4', 'vec4'], ['rot', 'rotation'], ['netId', 'net id'], ['spawn', 'spawn code'], ['json', 'all (JSON)']].map(([w, l]) => chip(l, 'api', { fn: 'inspect.copy', args: { what: w } })).join('')}</div></div>
    <div class="mt-3"><div class="label">Actions</div><div class="grid grid-cols-3 gap-1.5">
      ${[['Freeze', 'freeze'], ['Collision', 'collision'], ['Visible', 'visible'], ['On ground', 'ground'], ['Bring here', 'bring'], ['Teleport to', 'tpTo'], ['Edit in placer', 'edit'], ['Hide model', 'hideModel']].map(([l, a]) => apiBtn(l, 'inspect.action', { action: a }, { then: 'sel' })).join('')}
      ${apiBtn('Delete', 'inspect.action', { action: 'delete' }, { cls: 'btn-danger', icon: 'trash', then: 'sel' })}
    </div></div>
    <div class="mt-3 grid grid-cols-2 gap-3">
      ${range('insp.alpha', 0, 255, 5, 'Alpha', 'inspAlpha')}
      <div><span class="label">Heading</span><div class="flex gap-1.5">${inp('insp.heading', { type: 'number', ph: num(i.heading, 1), step: 1 })}${btn('Set', 'inspHeading', { cls: 'btn-sm h-8' })}</div></div>
    </div>` : empty('Nothing selected'))}`
}

// ── PLACER ────────────────────────────────────────────────────
function vPlacer() {
  const p = S.placer, c = p.cur
  const allProps = Object.values(D.props).flat()
  const axis = (k, label, step) => `
    <div><span class="label">${label}</span><div class="flex">
      <button class="btn btn-sm h-8 rounded-r-none px-2" data-act="nudge" data-axis="${k}" data-dir="-1">−</button>
      <input class="input mono h-8 rounded-none border-x-0 text-center" data-pc="${k}" value="${c ? num(c[k], k.startsWith('r') ? 2 : 3) : ''}">
      <button class="btn btn-sm h-8 rounded-l-none px-2" data-act="nudge" data-axis="${k}" data-dir="1">+</button>
    </div></div>`
  return `
  <div class="flex flex-wrap items-center gap-2">
    ${btn(p.active ? 'Placer on' : 'Start placer', 'placerToggle', { cls: p.active ? 'on' : 'btn-primary', icon: 'box' })}
    ${p.active ? `<span class="badge bg-white/5 text-muted">mode: ${p.mode}</span>${p.follow ? badge('following aim') : ''}` : ''}
  </div>
  ${sec('Spawn a prop', `
    <div class="flex gap-2">${inp('placer.model', { mono: true, ph: 'prop_name or hash', list: 'dl-props', enter: 'placerSpawn' })}${btn('Spawn', 'placerSpawn', { cls: 'btn-primary', icon: 'plus' })}</div>
    ${datalist('dl-props', allProps)}
    <div class="mt-2 flex flex-wrap gap-1">${Object.keys(D.props).map(k => chip(k, 'seg', { model: 'placer.cat', v: k }, p.cat === k)).join('')}</div>
    <div class="mt-2 flex flex-wrap gap-1">${D.props[p.cat].map(m => `<button class="chip font-mono" data-act="placerSpawnModel" data-m="${m}">${m}</button>`).join('')}</div>
    ${p.recent.length ? `<div class="label mt-3">Recent</div><div class="flex flex-wrap gap-1">${p.recent.map(m => `<button class="chip font-mono" data-act="placerSpawnModel" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>` : ''}`)}
  ${sec('Selected object', c && p.current ? `
    <div class="card">
      <div class="mb-3 flex items-center gap-2"><span class="font-mono text-[11px] text-accent">#${p.current}</span><span class="truncate font-mono text-[13px]">${esc(c.model)}</span>${c.external ? badge('world object', 'warn') : ''}</div>
      <div class="grid grid-cols-3 gap-2">${axis('x', 'X', p.posStep)}${axis('y', 'Y', p.posStep)}${axis('z', 'Z', p.posStep)}${axis('rx', 'Pitch', p.rotStep)}${axis('ry', 'Roll', p.rotStep)}${axis('rz', 'Yaw', p.rotStep)}</div>
      <div class="mt-3 grid grid-cols-2 gap-3">
        ${field('Move step (m)', `<select class="input" data-model="placer.posStep" data-num>${[0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1].map(v => `<option ${p.posStep === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}
        ${field('Rotate step (°)', `<select class="input" data-model="placer.rotStep" data-num>${[0.5, 1, 5, 15, 45, 90].map(v => `<option ${p.rotStep === v ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-2">${seg('placer.mode', [['move', 'Move'], ['rotate', 'Rotate']], 'placerMode')}
        <button class="btn btn-sm ${p.follow ? 'on' : ''}" data-act="placerFollow">Follow aim</button>
        <button class="btn btn-sm ${c.collision ? 'on' : ''}" data-act="placerFlag" data-k="collision">Collision</button>
        <button class="btn btn-sm ${c.frozen ? 'on' : ''}" data-act="placerFlag" data-k="frozen">Frozen</button></div>
      <div class="mt-3 grid grid-cols-3 gap-1.5">
        ${apiBtn('Snap to ground', 'placer.ground', {}, { then: 'pcur' })}${apiBtn('Reset rotation', 'placer.resetRot', {}, { then: 'pcur' })}${apiBtn('Bring to me', 'placer.toMe', {}, { then: 'pcur' })}
        ${apiBtn('Duplicate', 'placer.duplicate', {}, { then: 'placer' })}${apiBtn('Done', 'placer.select', { index: 0 }, { then: 'placer' })}${apiBtn('Delete', 'placer.delete', {}, { cls: 'btn-danger', icon: 'trash', then: 'placer' })}
      </div>
    </div>` : empty('Spawn a prop, or click one of your placed props with the placer on.', 'box'))}
  ${sec(`Placed (${p.list.length})`, p.list.length ? `
    <div class="flex flex-col gap-1">${p.list.map((o, i) => `
      <div class="row-item ${p.current === i + 1 ? 'bg-accent/10' : ''}"><span class="w-6 font-mono text-[11px] text-accent">#${i + 1}</span>
      <span class="flex-1 truncate font-mono text-[11.5px]">${esc(o.model)}</span><span class="font-mono text-[10.5px] text-faint">${num(o.x, 1)}, ${num(o.y, 1)}, ${num(o.z, 1)}</span>
      ${apiBtn('Select', 'placer.select', { index: i + 1 }, { cls: 'btn-sm btn-ghost', then: 'placer' })}
      ${apiBtn('', 'placer.delete', { index: i + 1 }, { cls: 'btn-sm btn-ghost', icon: 'trash', then: 'placer' })}</div>`).join('')}</div>
    <div class="mt-3 flex flex-wrap items-center gap-1.5"><span class="label mb-0 mr-1">Export</span>${[['lua', 'Lua code'], ['config', 'Config table'], ['json', 'JSON']].map(([f, l]) => chip(l, 'api', { fn: 'placer.export', args: { fmt: f } })).join('')}
      <span class="ml-auto">${apiBtn('Clear all', 'placer.clear', {}, { cls: 'btn-sm btn-danger', then: 'placer' })}</span></div>` : empty('Nothing placed yet', 'box'))}
  ${sec('Saved sets', `
    <div class="flex gap-2">${inp('placer.setName', { ph: 'Set name…' })}${btn('Save set', 'placerSaveSet', { icon: 'save' })}</div>
    <div class="mt-2 flex flex-col gap-1">${p.sets.map(s => `<div class="row-item"><span class="flex-1 text-[12.5px]">${esc(s.name)}</span><span class="text-[11px] text-faint">${s.count} props</span>
      ${apiBtn('Load', 'placer.loadSet', { name: s.name }, { cls: 'btn-sm btn-ghost', then: 'placer' })}${apiBtn('', 'placer.deleteSet', { name: s.name }, { cls: 'btn-sm btn-ghost', icon: 'trash', then: 'sets' })}</div>`).join('')}</div>`)}
  ${sec('Controls (mouse freed)', keys([['LMB', 'Drop / select'], ['F', 'Follow aim'], ['Arrows', 'Move / rotate'], ['PgUp/PgDn', 'Up/down · roll'], ['R', 'Move ↔ rotate'], ['G', 'Snap to ground'], ['Shift / Alt', 'Fast / fine'], ['Enter', 'Done'], ['Del', 'Delete']]))}`
}

// ── ZONES ─────────────────────────────────────────────────────
function vZones() {
  const z = S.zones
  let shape = ''
  if (z.shape === 'poly') {
    shape = `
      <div class="flex flex-col gap-1">${z.points.length ? z.points.map((p, i) => `<div class="row-item"><span class="w-6 font-mono text-[11px] text-accent">${i + 1}</span><span class="flex-1 font-mono text-[11.5px] text-muted">${num(p.x)}, ${num(p.y)}, ${num(p.z)}</span>${apiBtn('', 'zones.removePoint', { index: i + 1 }, { cls: 'btn-sm btn-ghost', icon: 'trash', then: 'zones' })}</div>`).join('') : empty('Free the mouse and left-click the ground to add points. E adds a point at your feet.', 'zone')}</div>
      <div class="mt-3 grid grid-cols-2 gap-3">
        ${field('Min Z', inp('zones.minZ', { type: 'number', step: 0.1, mono: true, on: 'zoneZ', value: z.minZ != null ? num(z.minZ) : '' }))}
        ${field('Max Z', inp('zones.maxZ', { type: 'number', step: 0.1, mono: true, on: 'zoneZ', value: z.maxZ != null ? num(z.maxZ) : '' }))}
      </div>
      ${z.zLocked ? `<button class="btn btn-ghost btn-sm mt-2" data-act="zoneAutoZ">Back to automatic height</button>` : '<p class="mt-2 text-[11px] text-faint">Height follows your points (lowest −1 m, highest +3 m) until you type your own.</p>'}`
  } else if (z.shape === 'box') {
    shape = `
      <div class="grid grid-cols-3 gap-2">${['x', 'y', 'z'].map(k => field(`Size ${k.toUpperCase()}`, inp(`zones.box.size.${k}`, { type: 'number', step: 0.25, mono: true, on: 'zoneBox' }))).join('')}</div>
      <div class="mt-3">${range('zones.box.rot', 0, 359, 1, 'Rotation', 'zoneBox')}</div>
      <p class="mt-2 text-[11px] text-faint">${z.box.center ? `Centre ${num(z.box.center.x)}, ${num(z.box.center.y)}, ${num(z.box.center.z)}` : 'Left-click to place the centre.'} Scroll rotates the box.</p>`
  } else {
    shape = `${range('zones.sphere.radius', 0.25, 50, 0.25, 'Radius', 'zoneSphere')}
      <p class="mt-2 text-[11px] text-faint">${z.sphere.center ? `Centre ${num(z.sphere.center.x)}, ${num(z.sphere.center.y)}, ${num(z.sphere.center.z)}` : 'Left-click to place the centre.'} Scroll changes the radius.</p>`
  }
  return `
  <div class="flex flex-wrap items-center gap-2">
    ${btn(z.active ? 'Drawing' : 'Start drawing', 'zoneToggle', { cls: z.active ? 'on' : 'btn-primary', icon: 'zone' })}
    ${seg('zones.shape', [['poly', 'Poly'], ['box', 'Box'], ['sphere', 'Sphere']], 'zoneShape')}
    <span data-inside class="badge ml-auto ${z.inside ? 'bg-ok/15 text-ok' : 'bg-white/5 text-faint'}">${z.inside ? 'you are inside' : 'outside'}</span>
  </div>
  <div class="mt-3">${field('Zone name', inp('zones.name', { on: 'zoneName' }))}</div>
  ${sec(z.shape === 'poly' ? `Points (${z.points.length})` : 'Shape', shape)}
  ${sec('Export', `<div class="grid grid-cols-4 gap-1.5">${[['ox', 'ox_lib'], ['ox_target', 'ox_target'], ['polyzone', 'PolyZone'], ['json', 'JSON']].map(([f, l]) => apiBtn(l, 'zones.export', { fmt: f }, { icon: 'copy' })).join('')}</div>
    <div class="mt-2 flex gap-2">${apiBtn('Teleport to zone', 'zones.tpTo', {}, { cls: 'btn-ghost', icon: 'tp' })}${apiBtn('Save', 'zones.save', {}, { cls: 'btn-ghost', icon: 'save', then: 'zsaved' })}${apiBtn('Clear', 'zones.clear', {}, { cls: 'btn-ghost', icon: 'trash', then: 'zones' })}</div>`)}
  ${z.saved.length ? sec('Saved zones', `<div class="flex flex-col gap-1">${z.saved.map(s => `<div class="row-item"><span class="flex-1 text-[12.5px]">${esc(s.name)}</span><span class="badge bg-white/5 text-faint">${s.shape}</span>${apiBtn('Load', 'zones.load', { name: s.name }, { cls: 'btn-sm btn-ghost', then: 'zones' })}${apiBtn('', 'zones.delete', { name: s.name }, { cls: 'btn-sm btn-ghost', icon: 'trash', then: 'zsaved' })}</div>`).join('')}</div>`) : ''}
  ${sec('Controls (mouse freed)', keys([['LMB', 'Add point / centre'], ['E', 'Point at feet'], ['Backspace', 'Undo point'], ['Scroll', 'Rotation / radius']]))}`
}

// ── ANIMATIONS ────────────────────────────────────────────────
const FLAGS = [[1, 'Loop'], [2, 'Hold last frame'], [16, 'Upper body'], [32, 'Can move'], [256, 'Additive'], [512, 'No collision']]
function vAnim() {
  const a = S.anim, s = sub()
  const target = `<div class="flex flex-wrap items-center gap-2">${seg('anim.target', [['self', 'On me'], ['ped', 'On test ped']])}
    <div class="ml-auto flex gap-1.5">${inp('anim.pedModel', { mono: true, cls: 'w-40', list: 'dl-peds' })}${btn(a.testPed ? 'Respawn' : 'Spawn ped', 'animPed', { cls: 'btn-sm h-8' })}${a.testPed ? btn('', 'animPedRemove', { cls: 'btn-sm h-8 btn-ghost', icon: 'trash' }) : ''}</div></div>${datalist('dl-peds', D.peds)}`
  if (s === 'anims') {
    const q = a.search.toLowerCase()
    const list = D.anims.filter(x => !q || x.join(' ').toLowerCase().includes(q))
    const favs = a.favs
    return `${target}
    ${sec('Animation', `
      <div class="grid grid-cols-2 gap-2">${field('Dictionary', inp('anim.dict', { mono: true, enter: 'animPlay' }))}${field('Name', inp('anim.name', { mono: true, enter: 'animPlay' }))}</div>
      <div class="mt-2 grid grid-cols-4 gap-2">${field('Flag', inp('anim.flag', { type: 'number', mono: true, on: 'renderFlags' }))}${field('Blend in', inp('anim.blendIn', { type: 'number', mono: true, step: 0.5 }))}${field('Blend out', inp('anim.blendOut', { type: 'number', mono: true, step: 0.5 }))}${field('Duration', inp('anim.duration', { type: 'number', mono: true }))}</div>
      <div class="mt-2 flex flex-wrap gap-1" id="flagchips">${flagChips()}</div>
      <div class="mt-3">${range('anim.rate', 0.05, 3, 0.05, 'Playback speed')}</div>
      <div class="mt-3 flex flex-wrap gap-2">${btn('Play', 'animPlay', { cls: 'btn-primary', icon: 'play' })}${btn('Stop', 'animStop', { icon: 'stop' })}
        <div class="ml-auto flex gap-1">${chip('Copy native', 'animCopy', { style: 'native' })}${chip('ox_lib', 'animCopy', { style: 'ox' })}${chip('progressBar', 'animCopy', { style: 'progress' })}</div></div>
      <div class="card mt-3" id="scrub">${scrubHtml()}</div>`)}
    ${sec('Presets', `${inp('anim.search', { ph: 'Search presets…', instant: true, on: 'animSearch' })}
      <div class="mt-2 flex flex-col gap-0.5" id="animlist">${animList(list, favs)}</div>`)}`
  }
  if (s === 'scenarios') {
    const q = a.scSearch.toLowerCase()
    return `${target}${sec('Scenarios', `<div class="flex gap-2">${inp('anim.scSearch', { ph: 'Search…', instant: true, on: 'scSearch' })}${btn('Stop', 'animStop', { icon: 'stop' })}</div>
      <div class="mt-2 flex flex-col gap-0.5" id="sclist">${scList(q)}</div>`)}`
  }
  if (s === 'walk') {
    return `${target}${sec('Walk styles', `<div class="grid grid-cols-3 gap-1.5">${D.walks.map(([l, n]) => apiBtn(l, 'anim.walk', { name: n, target: a.target })).join('')}</div>
      <p class="mt-2 text-[11px] text-faint">Copy: <span class="font-mono">SetPedMovementClipset(ped, 'move_m@drunk@verydrunk', 0.25)</span>. Load it first with RequestAnimSet.</p>`)}`
  }
  const p = S.prop
  return `${target}
    ${sec('Prop', `<div class="flex gap-2">${inp('prop.model', { mono: true, list: 'dl-aprops' })}${btn(p.attached ? 'Re-attach' : 'Attach', 'propAttach', { cls: 'btn-primary' })}${p.attached ? apiBtn('Remove', 'prop.remove', {}, { then: 'propOff' }) : ''}</div>
      ${datalist('dl-aprops', D.attachProps)}
      <div class="mt-2">${field('Bone', `<select class="input" data-model="prop.bone" data-num data-on="propUpdate">${D.bones.map(([n, id]) => `<option value="${id}" ${p.bone === id ? 'selected' : ''}>${n} (${id})</option>`).join('')}</select>`)}</div>`)}
    ${sec('Offset & rotation', `<div class="grid grid-cols-2 gap-x-4 gap-y-3">
      ${range('prop.x', -1, 1, 0.005, 'X', 'propUpdate')}${range('prop.rx', -180, 180, 1, 'Rot X', 'propUpdate')}
      ${range('prop.y', -1, 1, 0.005, 'Y', 'propUpdate')}${range('prop.ry', -180, 180, 1, 'Rot Y', 'propUpdate')}
      ${range('prop.z', -1, 1, 0.005, 'Z', 'propUpdate')}${range('prop.rz', -180, 180, 1, 'Rot Z', 'propUpdate')}</div>
      <div class="mt-3 flex flex-wrap items-center gap-1.5"><span class="label mb-0 mr-1">Copy</span>${chip('AttachEntityToEntity', 'api', { fn: 'prop.copy', args: { style: 'native' } })}${chip('ox_lib prop', 'api', { fn: 'prop.copy', args: { style: 'ox' } })}${chip('rpemotes', 'api', { fn: 'prop.copy', args: { style: 'rpemotes' } })}</div>
      <p class="mt-2 text-[11px] text-faint">Tip: play an animation, pause it on the right frame in the Animations tab, then line the prop up here.</p>`)}`
}
const flagChips = () => FLAGS.map(([b, l]) => `<button class="chip ${(S.anim.flag & b) ? 'on' : ''}" data-act="flagBit" data-b="${b}">${b} · ${l}</button>`).join('')
const animList = (list, favs) => {
  const sorted = [...list].sort((x, y) => (favs.includes(y[1] + '/' + y[2]) ? 1 : 0) - (favs.includes(x[1] + '/' + x[2]) ? 1 : 0))
  return sorted.map(([l, d, n, f]) => {
    const fav = favs.includes(d + '/' + n)
    return `<div class="row-item group cursor-pointer" data-act="animPreset" data-d="${esc(d)}" data-n="${esc(n)}" data-f="${f}">
      <button class="${fav ? 'text-warn' : 'text-white/15 group-hover:text-faint'}" data-act="animFav" data-key="${esc(d + '/' + n)}">${I('star', 'h-3.5 w-3.5')}</button>
      <div class="min-w-0 flex-1"><div class="text-[12.5px]">${esc(l)}</div><div class="truncate font-mono text-[10.5px] text-faint">${esc(d)} · ${esc(n)}</div></div>
      <span class="font-mono text-[10.5px] text-faint">${f}</span></div>`
  }).join('') || '<div class="p-3 text-[12px] text-faint">No matches</div>'
}
const scList = q => D.scenarios.filter(x => !q || x.toLowerCase().includes(q)).map(n => `<div class="row-item cursor-pointer" data-act="api" data-fn="anim.scenario" data-args='${JSON.stringify({ name: n, target: S.anim.target })}'><span class="flex-1 font-mono text-[11.5px]">${n}</span>${I('play', 'h-3 w-3 text-faint')}</div>`).join('')
function scrubHtml() {
  const t = S.anim.time
  if (!t || !t.playing) return '<div class="text-[11.5px] text-faint">Nothing playing. Play an animation to scrub through it frame by frame.</div>'
  return `<div class="flex items-center gap-3">${btn('', 'animPause', { cls: 'btn-sm', icon: t.paused ? 'play' : 'pause' })}
    <input type="range" min="0" max="0.999" step="0.001" value="${t.time}" data-act-input="animScrub" class="flex-1">
    <span class="w-24 text-right font-mono text-[11px] text-muted">${num(t.time * t.length, 2)} / ${num(t.length, 2)}s</span></div>`
}

// ── FX ────────────────────────────────────────────────────────
function vFx() {
  const f = S.fx, s = sub()
  if (s === 'ptfx') return sec('Particle', `
      <div class="grid grid-cols-[1fr_2fr] gap-2">${field('Asset', inp('fx.asset', { mono: true }))}${field('Effect', inp('fx.name', { mono: true, enter: 'fxPlay' }))}</div>
      <div class="mt-3">${range('fx.scale', 0.1, 10, 0.1, 'Scale')}</div>
      <div class="mt-3 flex flex-wrap items-center gap-2">${seg('fx.where', [['front', 'In front'], ['aim', 'Aim point'], ['self', 'On me']])}
        <label class="ml-auto flex items-center gap-2 text-[11.5px] text-muted">Colour <input type="color" data-model="fx.color" value="${f.color}" class="h-7 w-9 cursor-pointer rounded border border-line bg-transparent"></label></div>
      <div>${tgl('fx.looped', 'Looped', null, 'Looped effects keep going until you stop them. Colour only works on looped.')}</div>
      <div class="mt-2 flex flex-wrap gap-2">${btn('Play', 'fxPlay', { cls: 'btn-primary', icon: 'play' })}${apiBtn(`Stop all${f.loops ? ` (${f.loops})` : ''}`, 'ptfx.stop', {}, { icon: 'stop', then: 'loops' })}${btn('Copy code', 'fxCopy', { cls: 'btn-ghost', icon: 'copy' })}</div>`) +
    sec('Presets', `<div class="flex flex-col gap-0.5">${D.ptfx.map(([a, n, l]) => `<div class="row-item cursor-pointer" data-act="fxPreset" data-a="${a}" data-n="${n}"><div class="flex-1"><div class="text-[12.5px]">${l}</div><div class="font-mono text-[10.5px] text-faint">${a} · ${n}</div></div>${I('play', 'h-3 w-3 text-faint')}</div>`).join('')}</div>`)
  if (s === 'markers') {
    const m = f.marker
    return `<div class="card">${tgl('fx.marker.enabled', 'Show marker', 'markerSet', 'Drawn every frame so you can tune it live.')}</div>
      ${sec('Marker', `
        ${field('Type', `<select class="input" data-model="fx.marker.type" data-num data-on="markerSet">${D.markers.map((l, i) => `<option value="${i}" ${m.type === i ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
        <div class="mt-3">${seg('fx.marker.where', [['self', 'In front of me'], ['aim', 'Aim point'], ['fixed', 'Fixed here']], 'markerSet')}</div>
        <div class="mt-3 grid grid-cols-3 gap-x-4 gap-y-3">${range('fx.marker.sx', 0.05, 10, 0.05, 'Size X', 'markerSet')}${range('fx.marker.sy', 0.05, 10, 0.05, 'Size Y', 'markerSet')}${range('fx.marker.sz', 0.05, 10, 0.05, 'Size Z', 'markerSet')}
          ${range('fx.marker.rx', -180, 180, 1, 'Rotation X', 'markerSet')}${range('fx.marker.offsetZ', -2, 3, 0.02, 'Offset Z', 'markerSet')}${range('fx.marker.a', 0, 255, 5, 'Alpha', 'markerSet')}</div>
        <div class="mt-3 flex items-center gap-3"><label class="flex items-center gap-2 text-[11.5px] text-muted">Colour <input type="color" data-model="fx.marker.color" data-on="markerSet" value="${m.color}" class="h-7 w-9 cursor-pointer rounded border border-line bg-transparent"></label></div>
        <div class="mt-2 grid grid-cols-3">${tgl('fx.marker.bob', 'Bob', 'markerSet')}${tgl('fx.marker.face', 'Face camera', 'markerSet')}${tgl('fx.marker.spin', 'Spin', 'markerSet')}</div>
        <div class="mt-2">${btn('Copy DrawMarker', 'markerCopy', { icon: 'copy' })}</div>`)}`
  }
  if (s === 'sounds') return sec('Sound', `
      <div class="grid grid-cols-2 gap-2">${field('Name', inp('fx.sound.name', { mono: true }))}${field('Sound set', inp('fx.sound.set', { mono: true }))}</div>
      <div class="mt-3 flex gap-2">${btn('Play', 'soundPlay', { cls: 'btn-primary', icon: 'play' })}${btn('Copy code', 'soundCopy', { cls: 'btn-ghost', icon: 'copy' })}</div>`) +
    sec('Presets', `<div class="flex flex-col gap-0.5">${D.sounds.map(([n, st]) => `<div class="row-item cursor-pointer" data-act="soundPreset" data-n="${n}" data-s="${st}"><div class="flex-1"><div class="font-mono text-[12px]">${n}</div><div class="font-mono text-[10.5px] text-faint">${st}</div></div>${I('play', 'h-3 w-3 text-faint')}</div>`).join('')}</div>`)
  if (s === 'tc') return sec('Timecycle modifier', `
      <div class="flex gap-2">${inp('fx.tc.name', { mono: true, enter: 'tcSet' })}${btn('Apply', 'tcSet', { cls: 'btn-primary' })}${apiBtn('Clear', 'tc.set', { name: '' })}</div>
      <div class="mt-3">${range('fx.tc.strength', 0, 1, 0.05, 'Strength', 'tcSet')}</div>
      <div class="mt-2">${btn('Copy code', 'tcCopy', { cls: 'btn-ghost', icon: 'copy' })}</div>`) +
    sec('Presets', `<div class="flex flex-wrap gap-1">${D.timecycles.map(n => `<button class="chip font-mono" data-act="tcPreset" data-n="${n}">${n}</button>`).join('')}</div>`)
  return sec('Screen effects (Animpostfx)', `<div class="mb-2 flex items-center gap-2">${tgl('fx.sfxLoop', 'Loop')}<span class="ml-auto">${apiBtn('Stop all', 'screen.effect', { name: '' }, { icon: 'stop' })}</span></div>
    <div class="flex flex-wrap gap-1">${D.screenFx.map(n => `<button class="chip font-mono" data-act="sfx" data-n="${n}">${n}</button>`).join('')}</div>
    <p class="mt-2 text-[11px] text-faint">Code: <span class="font-mono">AnimpostfxPlay('Name', 0, true)</span> · <span class="font-mono">AnimpostfxStopAll()</span></p>`)
}

// ── VEHICLE ───────────────────────────────────────────────────
function vVehicle() {
  const v = S.veh, s = sub()
  if (s === 'spawn') return sec('Spawn', `
      <div class="flex gap-2">${inp('veh.model', { mono: true, ph: 'adder, police, sultan…', list: 'dl-veh', enter: 'vehSpawn' })}${btn('Spawn', 'vehSpawn', { cls: 'btn-primary', icon: 'plus' })}</div>${datalist('dl-veh', D.vehicles)}
      <div class="mt-2 grid grid-cols-3">${tgl('veh.warp', 'Sit in it')}${tgl('veh.replace', 'Replace old')}${tgl('veh.maxed', 'Max mods')}</div>
      <div class="mt-1">${field('Plate', inp('veh.plate', { mono: true }))}</div>`) +
    (v.recent.length ? sec('Recent', `<div class="flex flex-wrap gap-1">${v.recent.map(m => `<button class="chip font-mono" data-act="vehSpawnModel" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>`) : '') +
    sec('Popular', `<div class="flex flex-wrap gap-1">${D.vehicles.map(m => `<button class="chip font-mono" data-act="vehSpawnModel" data-m="${m}">${m}</button>`).join('')}</div>`)
  if (s === 'current') return `
    <div class="card" id="vehlive">
      <div class="flex items-start justify-between"><div><div class="text-[15px] font-semibold" data-live="vlabel">Not in a vehicle</div><div class="font-mono text-[11px] text-faint"><span data-live="vdisplay"></span> · <span data-live="vplate"></span> · class <span data-live="vclass"></span></div></div>
        <div class="text-right"><div class="font-mono text-[26px] font-semibold leading-none" data-live="vspeed">0</div><div class="text-[10px] uppercase tracking-wider text-faint">km/h · gear <span data-live="vgear">0</span></div></div></div>
      <div class="mt-3 grid grid-cols-2 gap-x-5 gap-y-2.5">
        ${['RPM:vrpm', 'Engine:vengine', 'Body:vbody', 'Fuel:vfuel'].map(x => { const [l, k] = x.split(':'); return `<div><div class="mb-1 flex justify-between text-[11px]"><span class="text-faint">${l}</span><span class="font-mono" data-live="${k}">—</span></div><div class="bar"><i data-bar="${k}" style="width:0%"></i></div></div>` }).join('')}
      </div>
      <div class="mt-3 grid grid-cols-2 gap-x-5">${liveKv('Tank health', 'vtank')}${liveKv('Net id', 'vnet')}</div>
    </div>
    ${sec('Actions', `<div class="grid grid-cols-4 gap-1.5">${[['Fix', 'fix'], ['Clean', 'clean'], ['Flip', 'flip'], ['Fuel', 'fuel'], ['Engine', 'engine'], ['Doors', 'doors'], ['Livery', 'livery'], ['Extras', 'extras']].map(([l, a]) => apiBtn(l, 'veh.action', { action: a })).join('')}
      ${apiBtn('Max mods', 'veh.maxMods', {})}${apiBtn('Delete', 'veh.action', { action: 'delete' }, { cls: 'btn-danger col-span-1' })}</div>
      <div class="mt-3 grid grid-cols-2 gap-3">
        <div><span class="label">Colour</span><div class="flex gap-1.5"><input type="color" data-model="veh.color" value="${v.color}" class="h-8 w-10 cursor-pointer rounded border border-line bg-transparent">${btn('Apply', 'vehColor', { cls: 'flex-1' })}</div></div>
        <div><span class="label">Plate</span><div class="flex gap-1.5">${inp('veh.plate', { mono: true })}${btn('Set', 'vehPlate')}</div></div>
      </div>`)}
    ${sec('Performance timer', `<div class="card grid grid-cols-3 text-center">
        <div><div class="font-mono text-[18px] font-semibold" data-live="v100">—</div><div class="text-[10.5px] text-faint">0–100 km/h</div></div>
        <div><div class="font-mono text-[18px] font-semibold" data-live="v200">—</div><div class="text-[10.5px] text-faint">0–200 km/h</div></div>
        <div><div class="font-mono text-[18px] font-semibold" data-live="vtop">—</div><div class="text-[10.5px] text-faint">top speed</div></div></div>
      <div class="mt-2 flex gap-2">${apiBtn('Arm / reset (stand still)', 'veh.perf', { reset: true }, { icon: 'refresh' })}${apiBtn('Off', 'veh.perf', { stop: true }, { cls: 'btn-ghost' })}</div>`)}
    ${sec('Copy', `<div class="flex flex-wrap gap-1.5">${chip('model', 'api', { fn: 'veh.copy', args: { what: 'model' } })}${chip('spawn code', 'api', { fn: 'veh.copy', args: { what: 'spawn' } })}${chip('vec4 coords', 'api', { fn: 'veh.copy', args: { what: 'coords' } })}</div>`)}`
  // handling
  const h = v.handling
  return `<div class="flex items-center gap-2">${apiBtn(h ? 'Reload' : 'Load my vehicle', 'handling.get', {}, { cls: h ? '' : 'btn-primary', icon: 'refresh', then: 'handling' })}${h ? `<span class="font-mono text-[12px] text-muted">${esc(h.display)}</span><span class="ml-auto">${apiBtn('Copy as Lua', 'handling.copy', {}, { icon: 'copy' })}</span>` : ''}</div>
    <div class="mt-3 rounded-lg border border-warn/20 bg-warn/[0.06] px-3 py-2 text-[11.5px] text-warn/90">Live values from memory. Changes apply instantly to this vehicle only and reset when it respawns. A few fields (steering lock, drive/brake bias, max flat vel, drag) are stored in converted units, so they don't match handling.meta 1:1.</div>
    ${h ? `<div class="mt-3">${inp('veh.hsearch', { ph: 'Filter fields…', instant: true, on: 'hFilter' })}</div><div id="hfields">${hFields()}</div>` : ''}`
}
function hFields() {
  const h = S.veh.handling; if (!h) return ''
  const q = S.veh.hsearch.toLowerCase()
  const groups = {}
  h.fields.filter(f => !q || f.field.toLowerCase().includes(q)).forEach(f => (groups[f.group] = groups[f.group] || []).push(f))
  return Object.entries(groups).map(([g, fs]) => sec(g, `<div class="grid grid-cols-2 gap-x-3 gap-y-2">${fs.map(f => `
    <label class="block"><span class="label font-mono text-[10.5px]">${f.field}</span><input class="input mono h-7" type="number" step="${f.type === 'i' ? 1 : 0.01}" value="${f.value == null ? '' : (f.type === 'i' ? f.value : Number(f.value.toFixed(5)))}" data-hf="${f.field}" data-ht="${f.type}"></label>`).join('')}</div>`)).join('')
}

// ── WORLD ─────────────────────────────────────────────────────
function vWorld() {
  const w = S.world, st = w.state || {}, s = sub()
  if (s === 'world') return `
    ${sec('Time', `<div class="card">
      <div class="flex items-baseline justify-between"><div class="font-mono text-[22px] font-semibold" data-live="clock">--:--</div>${st.time ? badge('overridden') : '<span class="text-[11px] text-faint">server time</span>'}</div>
      <div class="mt-3 grid grid-cols-2 gap-4">${range('world.h', 0, 23, 1, 'Hour')}${range('world.m', 0, 59, 1, 'Minute')}</div>
      <div class="mt-3 flex flex-wrap gap-1.5">${btn('Set time', 'worldTime', { cls: 'btn-primary' })}${[['Dawn', 6], ['Noon', 12], ['Dusk', 19], ['Night', 0]].map(([l, hh]) => chip(l, 'worldTimeQuick', { h: hh })).join('')}
        <span class="ml-auto">${apiBtn('Release', 'world.time', { clear: true }, { cls: 'btn-ghost', then: 'world' })}</span></div></div>`)}
    ${sec('Weather', `<div class="flex flex-wrap gap-1">${D.weather.map(x => chip(x, 'api', { fn: 'world.weather', args: { weather: x }, then: 'world' }, st.weather === x)).join('')}</div>
      <div class="mt-2">${apiBtn('Release weather', 'world.weather', { clear: true }, { cls: 'btn-ghost', then: 'world' })}</div>`)}
    ${sec('Traffic & peds', `<div class="grid grid-cols-2 gap-4">${range('world.veh', 0, 1, 0.05, 'Vehicles')}${range('world.ped', 0, 1, 0.05, 'Peds')}</div>
      <div class="mt-3 flex gap-2">${btn('Apply', 'worldDensity', { cls: 'btn-primary' })}${chip('Empty city', 'worldDensityZero', {})}${apiBtn('Release', 'world.density', { clear: true }, { cls: 'btn-ghost', then: 'world' })}</div>`)}
    ${sec('Lights', `<div class="tgl ${st.blackout ? 'on' : ''}" data-act="blackout"><div><div class="text-[12.5px]">Blackout</div><div class="text-[11px] text-faint">Turns off city lights (vehicles keep theirs).</div></div><span class="sw"></span></div>`)}
    ${sec('Clear area', `${range('world.radius', 5, 500, 5, 'Radius (m)')}
      <div class="mt-3 grid grid-cols-3 gap-1.5">${[['Peds', 'peds'], ['Vehicles', 'vehicles'], ['Objects', 'objects'], ['Cops', 'cops'], ['Fire', 'fire'], ['Everything', 'all']].map(([l, k]) => btn(l, 'worldClear', { data: { w: k }, cls: k === 'all' ? 'btn-danger' : '' })).join('')}</div>`)}
    <p class="mt-4 text-[11px] text-faint">Time, weather and traffic only change for you. They're re-applied every frame, so sync scripts can't undo them until you release.</p>`
  const t = (k, l, d) => `<div class="tgl ${st[k] ? 'on' : ''}" data-act="selfToggle" data-k="${k}"><div><div class="text-[12.5px]">${l}</div>${d ? `<div class="text-[11px] text-faint">${d}</div>` : ''}</div><span class="sw"></span></div>`
  return `
    ${sec('Toggles', `<div class="grid grid-cols-2">${t('god', 'God mode')}${t('noclip', 'Noclip', 'WASD + Q/E, scroll for speed')}${t('invisible', 'Invisible', 'Others can\'t see you')}${t('noRagdoll', 'No ragdoll')}${t('stamina', 'Infinite stamina')}${t('superJump', 'Super jump')}${t('fastRun', 'Fast run & swim')}</div>`)}
    ${sec('Actions', `<div class="grid grid-cols-3 gap-1.5">${[['Heal', 'heal'], ['Armour', 'armour'], ['Revive', 'revive'], ['Clean ped', 'clean'], ['Remove weapons', 'removeWeapons'], ['Kill', 'suicide']].map(([l, a]) => apiBtn(l, 'self.action', { action: a }, { cls: a === 'suicide' ? 'btn-danger' : '' })).join('')}</div>`)}
    ${sec('Weapon', `<div class="flex gap-2">${inp('self.weapon', { mono: true, list: 'dl-weap' })}${btn('Give', 'selfWeapon')}</div>${datalist('dl-weap', D.weapons)}`)}
    ${sec('Ped model', `<div class="flex gap-2">${inp('self.model', { mono: true, list: 'dl-peds2' })}${btn('Set model', 'selfModel')}</div>${datalist('dl-peds2', D.peds)}
      <p class="mt-1.5 text-[11px] text-faint">Changing model resets your clothes. Rejoin or reload your skin to get them back.</p>`)}`
}

// ── DEBUG / OVERLAYS ──────────────────────────────────────────
function vDebug() {
  const o = S.ov
  return `
  ${sec('Overlays', `
    ${tgl('ov.hud', 'Coords HUD', 'ovSet', 'Small live readout in the top-left corner, even with the panel closed.')}
    ${tgl('ov.labels', 'Entity labels', 'ovSet', 'Model name, handle, net id and distance over nearby entities.')}
    <div class="ml-2.5 mt-1 flex flex-wrap items-center gap-1.5">${[['CVehicle', 'Vehicles'], ['CPed', 'Peds'], ['CObject', 'Objects']].map(([k, l]) => chip(l, 'ovType', { k }, o.labelTypes[k])).join('')}</div>
    <div class="ml-2.5 mt-3">${range('ov.labelRange', 5, 100, 5, 'Label range (m)', 'ovSet')}</div>`)}
  ${sec('Control finder', `
    ${tgl('ov.controls', 'Show pressed controls', 'ovSet', 'Free the mouse and press keys: shows the control id to use in IsControlJustPressed.')}
    <div class="mt-2 flex flex-col gap-1" id="pressedlist">${pressedList()}</div>`)}`
}
const pressedList = () => S.ov.pressed.length ? S.ov.pressed.map(p => `<div class="row-item"><span class="w-12 font-mono text-[13px] font-semibold text-accent">${p.id}</span><span class="flex-1 text-[12px] text-muted">${esc(D.controls[p.id] || '')}</span>${btn('', 'copyText', { cls: 'btn-sm btn-ghost', icon: 'copy', data: { text: `IsControlJustPressed(0, ${p.id})`, label: 'control ' + p.id } })}</div>`).join('') : '<div class="text-[11.5px] text-faint">Nothing pressed yet.</div>'

// ── CODE ──────────────────────────────────────────────────────
function vCode() {
  const c = S.code, s = sub()
  if (s === 'console') {
    if (!S.cfg.luaConsole) return empty('The Lua console is turned off in config.lua (Config.LuaConsole).', 'code')
    return `
    <div class="relative">
      <textarea id="console" class="input mono h-56 text-[12px]" data-model="code.src" spellcheck="false">${esc(c.src)}</textarea>
      <div class="absolute bottom-2 right-2 flex gap-1.5">${btn('Run', 'luaRun', { cls: 'btn-primary btn-sm', icon: 'play' })}</div>
    </div>
    <div class="mt-2 flex flex-wrap items-center gap-1">${['ped', 'veh', 'coords', 'selected', 'dump(t)', 'GetEntityModel(ped)'].map(x => `<button class="chip font-mono" data-act="luaInsert" data-t="${esc(x)}">${esc(x)}</button>`).join('')}<span class="ml-auto text-[11px] text-faint"><span class="kbd">Ctrl Enter</span> run</span></div>
    ${sec(`Output${c.ran ? ` · ${c.ms} ms` : ''}`, `<pre class="code max-h-64 min-h-16 ${c.ok ? 'text-ok/90' : 'text-danger'} select-text" id="luaout">${esc(c.out || (c.ran ? '(nothing returned)' : 'Runs in your own client. print() and return values show up here.'))}</pre>`,
      c.out ? `<button class="btn btn-ghost btn-xs" data-act="copyText" data-text="${esc(c.out)}" data-label="console output">Copy</button>` : '')}
    ${c.hist.length ? sec('History', `<div class="flex flex-col gap-0.5">${c.hist.map((h, i) => `<div class="row-item cursor-pointer" data-act="luaHist" data-i="${i}"><span class="flex-1 truncate font-mono text-[11px] text-muted">${esc(h.replace(/\n/g, ' ⏎ '))}</span></div>`).join('')}</div>`) : ''}`
  }
  if (s === 'snippets') return D.snippets.map(([t, code]) => sec(t, `<div class="relative"><pre class="code max-h-56 select-text">${esc(code)}</pre><button class="btn btn-sm absolute right-2 top-2" data-act="copyText" data-text="${esc(code)}" data-label="${esc(t)}">${I('copy')}Copy</button></div>`)).join('')
  // scaffold
  const sc = S.scaffold
  const files = scaffold(sc)
  const names = Object.keys(files)
  if (!files[sc.open]) sc.open = names[0]
  return `
    <div class="grid grid-cols-2 gap-2">${field('Resource name', inp('scaffold.name', { mono: true, on: 'render' }))}${field('Author', inp('scaffold.author', { on: 'render' }))}</div>
    <div class="mt-3">${field('Framework', seg('scaffold.fw', [['standalone', 'Standalone'], ['esx', 'ESX'], ['qb', 'QBCore'], ['qbox', 'Qbox']]))}</div>
    <div class="mt-3 grid grid-cols-3">${tgl('scaffold.client', 'Client', 'render')}${tgl('scaffold.server', 'Server', 'render')}${tgl('scaffold.config', 'Config', 'render')}${tgl('scaffold.nui', 'NUI page', 'render')}${tgl('scaffold.locales', 'Locales', 'render')}${tgl('scaffold.sql', 'SQL (oxmysql)', 'render')}</div>
    ${sec(`Files (${names.length})`, `<div class="flex flex-wrap gap-1">${names.map(n => chip(n, 'seg', { model: 'scaffold.open', v: n }, n === sc.open)).join('')}</div>
      <div class="relative mt-2"><pre class="code max-h-80 select-text">${esc(files[sc.open])}</pre><button class="btn btn-sm absolute right-2 top-2" data-act="copyText" data-text="${esc(files[sc.open])}" data-label="${esc(sc.open)}">${I('copy')}Copy</button></div>
      <p class="mt-2 text-[11px] text-faint">Make a folder called <span class="font-mono text-muted">${esc(sc.name)}</span> in your resources, add each file, then <span class="font-mono text-muted">ensure ${esc(sc.name)}</span>.</p>`)}`
}

function scaffold(sc) {
  const n = sc.name || 'my_script', fw = sc.fw
  const out = {}
  const shared = [], client = [], server = []
  if (fw === 'qbox' || sc.locales) shared.push("'@ox_lib/init.lua'")
  if (sc.config) shared.push("'config.lua'")
  if (sc.locales) shared.push("'locales/*.lua'")
  if (sc.client) client.push("'client/main.lua'")
  if (sc.sql) server.push("'@oxmysql/lib/MySQL.lua'")
  if (sc.server) server.push("'server/main.lua'")
  const list = (k, arr) => arr.length ? `${k} {\n${arr.map(x => `    ${x},`).join('\n')}\n}\n` : ''
  out['fxmanifest.lua'] = `fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name '${n}'
author '${sc.author}'
description ''
version '1.0.0'

${list('shared_scripts', shared)}${list('client_scripts', client)}${list('server_scripts', server)}${sc.nui ? `ui_page 'web/index.html'\n\n${list('files', ["'web/index.html'", "'web/style.css'", "'web/app.js'"])}` : ''}${fw === 'esx' ? "\ndependency 'es_extended'\n" : fw === 'qb' ? "\ndependency 'qb-core'\n" : fw === 'qbox' ? "\ndependencies { 'qbx_core', 'ox_lib' }\n" : ''}`
  if (sc.config) out['config.lua'] = `Config = {}

Config.Debug = false
${sc.locales ? "Config.Locale = 'en'\n" : ''}
Config.Command = '${n.replace(/[^a-z0-9_]/gi, '')}'
`
  if (sc.locales) out['locales/en.lua'] = `Locales = Locales or {}

Locales['en'] = {
    hello = 'Hello %s!',
}

-- usage: L('hello', 'world')
function L(key, ...)
    local lang = Locales[Config and Config.Locale or 'en'] or Locales['en']
    local str = lang[key] or key
    return select('#', ...) > 0 and str:format(...) or str
end
`
  const bridgeC = {
    standalone: '',
    esx: "local ESX = exports.es_extended:getSharedObject()\n\n",
    qb: "local QBCore = exports['qb-core']:GetCoreObject()\n\n",
    qbox: "-- Qbox: player data via exports.qbx_core / QBX.PlayerData\n\n",
  }[fw]
  const bridgeS = {
    standalone: '',
    esx: "local ESX = exports.es_extended:getSharedObject()\n\n",
    qb: "local QBCore = exports['qb-core']:GetCoreObject()\n\n",
    qbox: "-- Qbox: exports.qbx_core:GetPlayer(source)\n\n",
  }[fw]
  if (sc.client) out['client/main.lua'] = `${bridgeC}${sc.nui ? `local open = false

local function setOpen(state)
    open = state
    SetNuiFocus(state, state)
    SendNUIMessage({ action = 'visible', data = state })
end

RegisterNUICallback('close', function(_, cb)
    setOpen(false)
    cb(true)
end)

` : ''}RegisterCommand(${sc.config ? 'Config.Command' : `'${n}'`}, function()
    ${sc.nui ? 'setOpen(not open)' : `print('${n} works!')`}
end, false)
${sc.server ? `
RegisterNetEvent('${n}:client:notify', function(msg)
    BeginTextCommandThefeedPost('STRING')
    AddTextComponentSubstringPlayerName(msg)
    EndTextCommandThefeedPostTicker(false, false)
end)
` : ''}`
  if (sc.server) {
    const getPlayer = { standalone: '', esx: '    local xPlayer = ESX.GetPlayerFromId(src)\n    if not xPlayer then return end\n', qb: '    local Player = QBCore.Functions.GetPlayer(src)\n    if not Player then return end\n', qbox: '    local Player = exports.qbx_core:GetPlayer(src)\n    if not Player then return end\n' }[fw]
    out['server/main.lua'] = `${bridgeS}RegisterNetEvent('${n}:server:doSomething', function(data)
    local src = source
${getPlayer}    -- always validate what the client sends
    if type(data) ~= 'table' then return end
${sc.sql ? `
    local rows = MySQL.query.await('SELECT * FROM \`${n}\` WHERE identifier = ?', { GetPlayerIdentifierByType(src, 'license') })
    print(('found %d rows'):format(#rows))
` : ''}
    TriggerClientEvent('${n}:client:notify', src, ${sc.locales ? "L('hello', GetPlayerName(src))" : "'Done!'"})
end)
`
  }
  if (sc.sql) out['sql/install.sql'] = `CREATE TABLE IF NOT EXISTS \`${n}\` (
    \`id\` INT NOT NULL AUTO_INCREMENT,
    \`identifier\` VARCHAR(64) NOT NULL,
    \`data\` LONGTEXT NULL,
    \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (\`id\`),
    INDEX (\`identifier\`)
);
`
  if (sc.nui) {
    out['web/index.html'] = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <link rel="stylesheet" href="style.css">
</head>
<body>
    <div id="app" class="hidden">
        <h1>${n}</h1>
        <button id="close">Close</button>
    </div>
    <script src="app.js"></script>
</body>
</html>
`
    out['web/style.css'] = `/* Keep html/body transparent and never set color-scheme on them in NUI */
html, body { margin: 0; background: transparent; font-family: system-ui, sans-serif; }
.hidden { display: none !important; }
#app {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    width: 420px; padding: 24px; border-radius: 16px;
    background: #13161b; color: #eceef1; color-scheme: dark;
}
`
    out['web/app.js'] = `const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : '${n}'
const post = (name, data = {}) => fetch(\`https://\${RES}/\${name}\`, { method: 'POST', body: JSON.stringify(data) })

window.addEventListener('message', (e) => {
    const { action, data } = e.data || {}
    if (action === 'visible') document.getElementById('app').classList.toggle('hidden', !data)
})

document.getElementById('close').addEventListener('click', () => post('close'))
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') post('close') })
`
  }
  out['README.md'] = `# ${n}\n\nBy ${sc.author}.\n\n## Install\n\n1. Put \`${n}\` in your resources folder.\n${sc.sql ? '2. Run `sql/install.sql` on your database.\n3' : '2'}. Add \`ensure ${n}\` to your server.cfg.\n`
  return out
}

// ── SERVER ────────────────────────────────────────────────────
function vServer() {
  const s = S.server, i = s.info
  const q = s.q.toLowerCase()
  const list = (s.list || []).filter(r => (!q || r.name.toLowerCase().includes(q)) && (!s.onlyStarted || r.state === 'started'))
  const stateCls = st => st === 'started' ? 'bg-ok/15 text-ok' : st === 'stopped' ? 'bg-white/5 text-faint' : 'bg-warn/15 text-warn'
  return `
  <div class="card grid grid-cols-3 gap-3 text-center">
    <div><div class="font-mono text-[18px] font-semibold">${i ? `${i.players}/${i.maxPlayers}` : '—'}</div><div class="text-[10.5px] text-faint">players</div></div>
    <div><div class="font-mono text-[18px] font-semibold">${i ? i.resources : '—'}</div><div class="text-[10.5px] text-faint">resources</div></div>
    <div><div class="font-mono text-[18px] font-semibold">${i ? fmtUptime(i.uptime) : '—'}</div><div class="text-[10.5px] text-faint">uptime</div></div>
  </div>
  ${i ? `<div class="mt-2 flex flex-wrap gap-1.5 text-[11px]"><span class="badge bg-white/5 text-muted">onesync ${esc(i.onesync)}</span><span class="badge bg-white/5 text-muted">build ${esc(i.gameBuild)}</span><span class="truncate text-faint">${esc(i.hostname)}</span></div>` : ''}
  ${sec('Resources', `
    <div class="flex gap-2">${inp('server.q', { ph: 'Search resources…', instant: true, on: 'resFilter' })}${btn('', 'serverLoad', { icon: 'refresh', title: 'Refresh' })}</div>
    <div class="mt-1">${tgl('server.onlyStarted', 'Only started', 'resFilter')}</div>
    ${!S.cfg.resourceControl ? '<p class="mt-1 text-[11px] text-warn">Resource control is turned off in config.lua.</p>' : ''}
    <div class="mt-2 flex flex-col gap-0.5" id="reslist">${s.list ? list.map(r => `
      <div class="row-item group"><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span class="truncate font-mono text-[12px]">${esc(r.name)}</span>${r.version ? `<span class="text-[10.5px] text-faint">v${esc(r.version)}</span>` : ''}</div>${r.author ? `<div class="truncate text-[10.5px] text-faint">${esc(r.author)}</div>` : ''}</div>
      <span class="badge ${stateCls(r.state)}">${esc(r.state)}</span>
      ${S.cfg.resourceControl ? `<div class="flex gap-1 opacity-50 group-hover:opacity-100">${r.state === 'started' ? `${btn('Restart', 'resAct', { cls: 'btn-sm', data: { n: r.name, a: 'restart' } })}${btn('Stop', 'resAct', { cls: 'btn-sm btn-ghost', data: { n: r.name, a: 'stop' } })}` : btn('Start', 'resAct', { cls: 'btn-sm', data: { n: r.name, a: 'start' } })}</div>` : ''}</div>`).join('') : empty('Loading…', 'server')}</div>`)}`
}
const fmtUptime = s => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m` }

// ── UTILS ─────────────────────────────────────────────────────
function vUtils() {
  const u = S.util, s = sub()
  if (s === 'hash') return sec('Joaat hash', `${inp('util.hash', { mono: true, ph: 'model / weapon / anything', instant: true, on: 'hashOut' })}<div class="mt-3" id="hashout">${hashOut()}</div>`)
  if (s === 'convert') return sec('Paste coordinates', `<textarea class="input mono h-20" data-model="util.conv" data-instant data-on="convOut" spellcheck="false">${esc(u.conv)}</textarea><div class="mt-3" id="convout">${convOut()}</div>`)
  if (s === 'color') return sec('Colour', `<div class="flex items-center gap-3"><input type="color" data-model="util.color" data-instant data-on="colorOut" value="${u.color}" class="h-12 w-16 cursor-pointer rounded-lg border border-line bg-transparent">${inp('util.color', { mono: true, instant: true, on: 'colorOut' })}</div><div class="mt-3" id="colorout">${colorOut()}</div>`)
  if (s === 'clip') return sec(`Clipboard history (${S.clip.length})`, S.clip.length ? `<div class="flex flex-col gap-1">${S.clip.map((c, i) => `<div class="row-item group items-start"><div class="min-w-0 flex-1"><div class="text-[11px] text-faint">${esc(c.label)} · ${new Date(c.t).toLocaleTimeString()}</div><pre class="mt-0.5 max-h-20 overflow-hidden whitespace-pre-wrap font-mono text-[11px] text-muted">${esc(c.text)}</pre></div><button class="btn btn-sm" data-act="reclip" data-i="${i}">${I('copy')}</button><button class="btn btn-sm btn-ghost" data-act="unclip" data-i="${i}">${I('x')}</button></div>`).join('')}</div>` : empty('Empty. Everything you copy lands here, even when copying to the clipboard fails.', 'copy'),
    S.clip.length ? '<button class="btn btn-ghost btn-xs" data-act="clipClear">Clear</button>' : '')
  return sec('Notes', `<textarea class="input mono h-96 text-[12px] select-text" data-model="util.notes" data-instant data-on="notesSave" spellcheck="false" placeholder="Scratchpad for coords, ids, todo lists… saved on this PC.">${esc(u.notes)}</textarea>`)
}
const copyRows = rows => `<div class="flex flex-col gap-1">${rows.map(([l, v]) => `<div class="row-item"><span class="w-24 text-[11px] text-faint">${l}</span><span class="flex-1 truncate font-mono text-[12px] select-text">${esc(v)}</span>${btn('', 'copyText', { cls: 'btn-sm btn-ghost', icon: 'copy', data: { text: v, label: l } })}</div>`).join('')}</div>`
function hashOut() {
  const t = S.util.hash.trim(); if (!t) return ''
  const u = joaat(t), sgn = u | 0
  return copyRows([['Unsigned', String(u)], ['Signed', String(sgn)], ['Hex', '0x' + u.toString(16).toUpperCase().padStart(8, '0')], ['Backticks', '`' + t + '`'], ['joaat()', `joaat('${t}')`]])
}
function convOut() {
  const n = parseNums(S.util.conv)
  if (n.length < 3) return '<div class="text-[11.5px] text-faint">Need at least x, y and z.</div>'
  const [x, y, z, h = 0] = n
  return copyRows(FORMATS.concat(['js']).map(f => [f, fmtCoords(f, x, y, z, h)]))
}
function colorOut() {
  const m = /^#?([0-9a-f]{6})$/i.exec(S.util.color.trim())
  if (!m) return '<div class="text-[11.5px] text-faint">Type a hex colour like #ff6a3d.</div>'
  const v = parseInt(m[1], 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255
  return copyRows([['Hex', '#' + m[1].toLowerCase()], ['RGB', `${r}, ${g}, ${b}`], ['Lua table', `{ r = ${r}, g = ${g}, b = ${b} }`], ['rgba()', `rgba(${r}, ${g}, ${b}, 1)`], ['0–1 floats', `${(r / 255).toFixed(3)}, ${(g / 255).toFixed(3)}, ${(b / 255).toFixed(3)}`], ['DrawMarker', `${r}, ${g}, ${b}, 200`]])
}

// ── SETTINGS ──────────────────────────────────────────────────
function vSettings() {
  return `
  ${sec('Panel', `
    <div class="flex items-center justify-between px-2.5 py-2"><span class="text-[12.5px]">Dock side</span>${seg('settings.side', [['left', 'Left'], ['right', 'Right']], 'settingsSave')}</div>
    ${tgl('settings.hideOnRelease', 'Hide panel when the mouse is freed', 'settingsSave', 'Otherwise the panel stays visible but faded.')}
    <div class="px-2.5 py-2">${range('settings.scale', 0.8, 1.25, 0.05, 'Size', 'settingsSave')}</div>`)}
  ${sec('Keys', keys([[S.cfg.openKey, 'Open / free mouse'], ['Esc', 'Close'], ['Ctrl K', 'Search'], ['Ctrl Enter', 'Run Lua']]) + `<p class="mt-2 text-[11px] text-faint">Change the open key in ESC → Settings → Key Bindings → FiveM.</p>`)}
  ${sec('About', `<div class="card text-[12px] leading-relaxed text-muted"><div class="mb-1 text-[13px] font-semibold text-fg">KD-DevTools v${esc(S.cfg.version)}</div>Free and open source (MIT) by <span class="text-accent">Koma Development</span>.<br>komadev.dk · discord.gg/komadev</div>`)}`
}

const VIEWS = { home: vHome, freecam: vFreecam, position: vPosition, inspector: vInspector, placer: vPlacer, zones: vZones, anim: vAnim, fx: vFx, vehicle: vVehicle, world: vWorld, debug: vDebug, code: vCode, server: vServer, utils: vUtils, settings: vSettings }

// ───────────────────────────────────────────────────────────── render
function render() {
  const rail = $('#rail')
  rail.innerHTML = TABS.map(([id, label, icon]) => `<button class="rail-btn ${S.tab === id ? 'active' : ''}" data-act="tab" data-tab="${id}" title="${label}">${I(icon)}${activeDot(id) ? '<span class="dot"></span>' : ''}</button>`).join('')
  const t = TABS.find(x => x[0] === S.tab) || ['settings', 'Settings', '', 'Panel preferences.']
  const subs = SUBS[S.tab]
  $('#tabhead').innerHTML = `<div class="text-[17px] font-semibold tracking-tight">${t[1]}</div><div class="mt-0.5 text-[11.5px] text-faint">${t[3]}</div>
    ${subs ? `<div class="mt-3 flex gap-1 overflow-x-auto border-b border-line">${subs.map(([id, l]) => `<button class="-mb-px whitespace-nowrap border-b-2 px-2.5 pb-2 text-[12px] font-medium transition ${sub() === id ? 'border-accent text-fg' : 'border-transparent text-faint hover:text-muted'}" data-act="sub" data-sub="${id}">${l}</button>`).join('')}</div>` : ''}`
  const content = $('#content')
  const scroll = content.scrollTop
  content.innerHTML = (VIEWS[S.tab] || vHome)()
  content.scrollTop = scroll
  updateLive()
}

function applyPanelLayout() {
  const p = $('#panel'), st = S.settings
  p.classList.toggle('right-4', st.side === 'right')
  p.classList.toggle('left-4', st.side === 'left')
  p.style.zoom = st.scale
  const ghost = S.visible && !S.focused
  const hide = !S.visible || (ghost && st.hideOnRelease)
  p.classList.toggle('hidden', hide)
  p.classList.toggle('flex', !hide)
  p.style.opacity = ghost ? '0.55' : '1'
  p.style.pointerEvents = ghost ? 'none' : 'auto'
  const g = $('#ghost')
  g.classList.toggle('hidden', !(ghost && st.hideOnRelease) || S.clean)
  g.style.right = st.side === 'right' ? '16px' : 'auto'
  g.style.left = st.side === 'left' ? '16px' : 'auto'
  g.innerHTML = `<div class="hint"><span class="grid h-4 w-4 place-items-center rounded bg-accent font-mono text-[8px] font-bold text-black">KD</span>DevTools · <span class="kbd">${esc(S.cfg.openKey)}</span> grab mouse</div>`
}

// ── live bindings ─────────────────────────────────────────────
const LIVE = {
  xyz: l => `${num(l.x)}, ${num(l.y)}, ${num(l.z)}`,
  xyz1: l => `${num(l.x, 1)}, ${num(l.y, 1)}, ${num(l.z, 1)}`,
  x: l => num(l.x, 3), y: l => num(l.y, 3), z: l => num(l.z, 3), h: l => num(l.h, 1),
  street: l => esc(l.street || '—') + (l.cross ? ` / ${esc(l.cross)}` : ''),
  zone: l => `${esc(l.zone || '—')} <span class="text-faint">${esc(l.zoneCode || '')}</span>`,
  interior: l => l.interior ? `${l.interior} · room ${l.room}` : 'outside',
  sid: l => l.serverId, fps: l => l.fps, clock: l => l.clock,
  cam: l => l.cam ? `${num(l.cam.x)}, ${num(l.cam.y)}, ${num(l.cam.z)} · rot ${num(l.cam.rx, 0)}, ${num(l.cam.rz, 0)} · fov ${num(l.cam.fov, 0)}` : '—',
  vlabel: l => l.vehicle ? esc(l.vehicle.label !== 'NULL' ? l.vehicle.label : l.vehicle.display) : 'Not in a vehicle',
  vdisplay: l => l.vehicle ? esc(l.vehicle.display.toLowerCase()) : '—', vplate: l => l.vehicle ? esc(l.vehicle.plate) : '—',
  vclass: l => l.vehicle ? l.vehicle.class : '—', vspeed: l => l.vehicle ? Math.round(l.vehicle.speed) : 0, vgear: l => l.vehicle ? l.vehicle.gear : 0,
  vrpm: l => l.vehicle ? num(l.vehicle.rpm, 2) : '—', vengine: l => l.vehicle ? num(l.vehicle.engine, 0) : '—', vbody: l => l.vehicle ? num(l.vehicle.body, 0) : '—',
  vfuel: l => l.vehicle ? num(l.vehicle.fuel, 1) : '—', vtank: l => l.vehicle ? num(l.vehicle.tank, 0) : '—', vnet: l => l.vehicle ? (l.vehicle.netId ?? 'local') : '—',
  v100: l => l.vehicle && l.vehicle.perf && l.vehicle.perf.t100 ? num(l.vehicle.perf.t100, 2) + 's' : '—',
  v200: l => l.vehicle && l.vehicle.perf && l.vehicle.perf.t200 ? num(l.vehicle.perf.t200, 2) + 's' : '—',
  vtop: l => l.vehicle && l.vehicle.perf && l.vehicle.perf.top ? Math.round(l.vehicle.perf.top) : '—',
}
const BARS = {
  vrpm: l => l.vehicle ? l.vehicle.rpm : 0, vengine: l => l.vehicle ? l.vehicle.engine / 1000 : 0,
  vbody: l => l.vehicle ? l.vehicle.body / 1000 : 0, vfuel: l => l.vehicle ? l.vehicle.fuel / 100 : 0,
}
function updateLive() {
  const l = S.live
  if (!l) return
  $$('[data-live]').forEach(el => { const f = LIVE[el.dataset.live]; if (f) el.innerHTML = f(l) })
  $$('[data-bar]').forEach(el => { const f = BARS[el.dataset.bar]; if (f) el.style.width = clamp(f(l) * 100, 0, 100) + '%' })
}

function renderOverlays() {
  const hide = S.clean
  // hints
  const h = $('#hints')
  h.innerHTML = (!hide && (!S.visible || !S.focused)) ? S.hints.map(([k, d]) => `<div class="hint"><span class="kbd">${esc(k)}</span>${esc(d)}</div>`).join('') : ''
  $('#crosshair').classList.toggle('hidden', !S.crosshair || hide || (S.visible && S.focused))
  // hud
  const hud = $('#hud')
  const showHud = S.ov.hud && !hide && S.live
  hud.classList.toggle('hidden', !showHud)
  if (showHud) {
    const l = S.live
    hud.innerHTML = `<div class="rounded-xl border border-white/10 bg-black/60 px-3 py-2 font-mono text-[11px] leading-[1.55] text-white/85 backdrop-blur">
      <div><span class="text-accent">x</span> ${num(l.x)}  <span class="text-accent">y</span> ${num(l.y)}  <span class="text-accent">z</span> ${num(l.z)}  <span class="text-accent">h</span> ${num(l.h, 1)}</div>
      <div class="text-white/55">${esc(l.street || '')} · ${esc(l.zone || '')}${l.interior ? ` · int ${l.interior}` : ''}</div>
      <div class="text-white/55">${l.fps} fps · ${l.clock}${l.freecam ? ` · cam ×${num(l.freecam.speed, 2)}` : ''}</div></div>`
  }
  // aim card
  const ac = $('#aimcard')
  const hv = S.insp.active && S.insp.live && S.insp.live.hover
  const showAc = hv && !hide && (!S.visible || !S.focused)
  ac.classList.toggle('hidden', !showAc)
  if (showAc) ac.innerHTML = `<div class="flex items-center gap-2 rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-[12px] backdrop-blur">${badge(hv.type)}<span class="font-mono text-white/90">${esc(hv.name || hv.modelHex)}</span><span class="font-mono text-[10.5px] text-white/45">#${hv.handle}${hv.netId ? ' · net ' + hv.netId : ''} · ${num(hv.dist, 1)}m</span></div>`
  // pressed
  const pr = $('#pressed')
  const showPr = S.ov.controls && !hide && S.ov.pressed.length && (!S.visible || !S.focused)
  pr.classList.toggle('hidden', !showPr); pr.classList.toggle('flex', !!showPr)
  if (showPr) pr.innerHTML = S.ov.pressed.slice(0, 6).map(p => `<div class="hint"><span class="font-mono font-semibold text-accent">${p.id}</span>${esc(D.controls[p.id] || '')}</div>`).join('')
}

// ───────────────────────────────────────────────────────────── actions
const pick = (o, ks) => ks.reduce((r, k) => (r[k] = o[k], r), {})
const hexToRgb = hex => { const v = parseInt(hex.slice(1), 16); return { r: v >> 16, g: (v >> 8) & 255, b: v & 255 } }

function applyState(kind, r) {
  if (kind === 'insp') S.insp.active = r
  if (kind === 'placer' && r) Object.assign(S.placer, { active: r.active, list: r.list, current: r.current, mode: r.mode, follow: r.follow, cur: r.current ? r.list[r.current - 1] : null })
  if (kind === 'zones' && r) Object.assign(S.zones, r)
  render()
}

const THEN = {
  render: () => render(),
  locs: r => { S.pos.locs = r; render() },
  world: r => { S.world.state = r; render() },
  sel: r => { S.insp.sel = r || null; render() },
  placer: r => applyState('placer', r),
  pcur: r => { if (r) S.placer.cur = r; render() },
  sets: r => { S.placer.sets = r; render() },
  zones: r => applyState('zones', r),
  zsaved: r => { S.zones.saved = r; render() },
  keys: r => { S.freecam.keys = r || []; render() },
  loops: r => { S.fx.loops = r || 0; render() },
  handling: r => { S.veh.handling = r; render() },
  propOff: () => { S.prop.attached = false; render() },
}

const A = {
  tab: d => { S.tab = d.tab; if (d.sub) S.sub[d.tab] = d.sub; store.set('tab', S.tab); store.set('sub', S.sub); render(); onTabEnter() },
  sub: d => { S.sub[S.tab] = d.sub; store.set('sub', S.sub); render(); onTabEnter() },
  tgl: (d, el) => { set(d.model, !get(d.model)); el.classList.toggle('on', !!get(d.model)); if (d.on) A[d.on](d, el) },
  seg: d => { set(d.model, d.num !== undefined ? parseFloat(d.v) : d.v); if (d.on) A[d.on](d); render() },
  api: d => { let args = {}; try { args = d.args ? JSON.parse(d.args) : {} } catch {} call(d.fn, args, r => { if (d.then && THEN[d.then]) THEN[d.then](r, args) }) },
  close: () => post('close'),
  palette: () => openPalette(),
  settings: () => { S.tab = 'settings'; render() },
  render: () => render(),
  copyText: d => doCopy(d.text, d.label || 'Text'),
  reclip: d => { const c = S.clip[+d.i]; if (c) { const ok = copyText(c.text); toast(ok ? `Copied: ${c.label}` : 'Copy failed', ok ? 'ok' : 'error') } },
  unclip: d => { S.clip.splice(+d.i, 1); store.set('clip', S.clip); render() },
  clipClear: () => { S.clip = []; store.set('clip', S.clip); render() },
  settingsSave: () => { store.set('settings', S.settings); applyPanelLayout() },

  quick: d => {
    const k = d.k, st = S.world.state
    if (k === 'freecam') A.freecamToggle()
    else if (k === 'inspector') A.inspToggle()
    else if (k === 'placer') A.tab({ tab: 'placer' })
    else if (k === 'noclip' || k === 'god') call('self.toggle', { key: k, on: !st[k] }, THEN.world)
    else if (k === 'hud' || k === 'labels') { S.ov[k] = !S.ov[k]; A.ovSet(); render() }
    else if (k === 'waypoint') call('pos.waypoint')
    else if (k === 'back') call('pos.back')
    else if (k === 'fix') call('veh.action', { action: 'fix' }, () => toast('Vehicle fixed', 'ok'))
    else if (k === 'clear') call('world.clear', { what: 'all', radius: 80 }, () => toast('Area cleared', 'ok'))
    else if (k === 'aim') call('pos.copyAim', { fmt: 'vec3' })
  },

  // freecam
  freecamToggle: () => call('freecam.toggle', {}, r => { S.freecam.active = r; render() }),
  freecamSet: () => call('freecam.set', pick(S.freecam, ['speed', 'fov', 'roll', 'smooth', 'hideHud', 'freezePed'])),
  freecamReset: () => { S.freecam.roll = 0; S.freecam.fov = 50; A.freecamSet(); render() },
  freecamPlay: () => call('freecam.play', { duration: +S.freecam.duration || 8, loop: S.freecam.loop }),
  freecamImport: () => call('freecam.importKeys', { json: S.freecam.importText }, r => { S.freecam.keys = r; S.freecam.importText = ''; toast(`Imported ${r.length} keyframes`, 'ok'); render() }),

  // position
  posCopy: d => call('pos.copy', { fmt: d.fmt, feet: S.pos.feet }),
  posTp: () => {
    const n = parseNums(S.pos.input)
    if (n.length < 2) return toast('Paste at least x and y', 'error')
    call('pos.tp', { x: n[0], y: n[1], z: n.length > 2 && !S.pos.ground ? n[2] : null, h: n[3], ground: S.pos.ground || n.length < 3 })
  },
  posHeading: () => call('pos.setHeading', { h: +S.pos.heading || 0 }),
  locAdd: () => call('loc.add', { name: S.pos.locName }, r => { S.pos.locName = ''; THEN.locs(r) }),

  // inspector
  inspToggle: () => call('inspect.toggle', { on: !S.insp.active }, r => { S.insp.active = r; if (r) toast(`Aim mode on: press ${S.cfg.openKey} to free the mouse and aim`, 'info'); render() }),
  inspAlpha: () => call('inspect.action', { action: 'alpha', value: S.insp.alpha }),
  inspHeading: () => call('inspect.action', { action: 'heading', value: +S.insp.heading || 0 }, THEN.sel),

  // placer
  placerToggle: () => call('placer.toggle', { on: !S.placer.active }, THEN.placer),
  placerSpawn: () => call('placer.spawn', { model: S.placer.model }, r => { THEN.placer(r); refreshRecent() }),
  placerSpawnModel: d => { S.placer.model = d.m; A.placerSpawn() },
  placerMode: () => call('placer.set', { mode: S.placer.mode }, () => {}),
  placerFollow: () => { S.placer.follow = !S.placer.follow; call('placer.set', { follow: S.placer.follow }, THEN.pcur) },
  placerFlag: d => { const c = S.placer.cur; if (!c) return; call('placer.set', { [d.k]: !c[d.k] }, THEN.pcur) },
  placerSaveSet: () => call('placer.saveSet', { name: S.placer.setName }, r => { S.placer.setName = ''; THEN.sets(r) }),
  nudge: d => {
    const isRot = d.axis.startsWith('r')
    call('placer.nudge', { axis: d.axis, amount: (isRot ? S.placer.rotStep : S.placer.posStep) * +d.dir }, r => { S.placer.cur = r; syncPc() })
  },

  // zones
  zoneToggle: () => call('zones.toggle', { on: !S.zones.active }, THEN.zones),
  zoneShape: () => call('zones.set', { shape: S.zones.shape }, THEN.zones),
  zoneName: () => call('zones.set', { name: S.zones.name }),
  zoneZ: () => call('zones.set', { minZ: S.zones.minZ, maxZ: S.zones.maxZ }, r => { Object.assign(S.zones, r); render() }),
  zoneAutoZ: () => call('zones.set', { zLocked: false }, THEN.zones),
  zoneBox: () => call('zones.set', { box: { size: S.zones.box.size, rot: S.zones.box.rot } }),
  zoneSphere: () => call('zones.set', { radius: S.zones.sphere.radius }),

  // anim
  animArgs: () => ({ ...pick(S.anim, ['dict', 'name', 'flag', 'blendIn', 'blendOut', 'duration', 'rate']), target: S.anim.target }),
  animPlay: () => call('anim.play', A.animArgs()),
  animStop: () => call('anim.stop', { target: S.anim.target }),
  animCopy: d => call('anim.copy', { ...A.animArgs(), style: d.style }),
  animPreset: (d, el, e) => { if (e && e.target.closest('[data-act="animFav"]')) return; Object.assign(S.anim, { dict: d.d, name: d.n, flag: +d.f }); render(); A.animPlay() },
  animFav: d => { const f = S.anim.favs, i = f.indexOf(d.key); i >= 0 ? f.splice(i, 1) : f.push(d.key); store.set('animFavs', f); render() },
  animSearch: () => { const q = S.anim.search.toLowerCase(); $('#animlist').innerHTML = animList(D.anims.filter(x => !q || x.join(' ').toLowerCase().includes(q)), S.anim.favs) },
  scSearch: () => { $('#sclist').innerHTML = scList(S.anim.scSearch.toLowerCase()) },
  renderFlags: () => { const el = $('#flagchips'); if (el) el.innerHTML = flagChips() },
  flagBit: d => { S.anim.flag ^= +d.b; const i = $('[data-model="anim.flag"]'); if (i) i.value = S.anim.flag; A.renderFlags() },
  animPed: () => call('anim.testPed', { model: S.anim.pedModel }, () => { S.anim.testPed = true; S.anim.target = 'ped'; render() }),
  animPedRemove: () => call('anim.testPed', { remove: true }, () => { S.anim.testPed = false; S.anim.target = 'self'; render() }),
  animPause: () => { const t = S.anim.time; if (t) call('anim.scrub', { pause: !t.paused }) },
  propAttach: () => call('prop.attach', { ...pick(S.prop, ['model', 'bone', 'x', 'y', 'z', 'rx', 'ry', 'rz']), target: S.anim.target }, () => { S.prop.attached = true; render() }),
  propUpdate: () => { if (S.prop.attached) api('prop.update', pick(S.prop, ['bone', 'x', 'y', 'z', 'rx', 'ry', 'rz']), true).catch(() => {}) },

  // fx
  fxPlay: () => call('ptfx.play', { asset: S.fx.asset, name: S.fx.name, scale: S.fx.scale, looped: S.fx.looped, where: S.fx.where, color: S.fx.looped ? hexToRgb(S.fx.color) : null }, r => { S.fx.loops = r; if (S.fx.looped) render() }),
  fxPreset: d => { S.fx.asset = d.a; S.fx.name = d.n; render(); A.fxPlay() },
  fxCopy: () => call('ptfx.copy', pick(S.fx, ['asset', 'name', 'scale', 'looped'])),
  markerArgs: () => { const m = S.fx.marker; return { ...m, ...hexToRgb(m.color), type: +m.type } },
  markerSet: () => call('marker.set', A.markerArgs(), () => render()),
  markerCopy: () => call('marker.copy', A.markerArgs()),
  soundPlay: () => call('sound.play', S.fx.sound),
  soundCopy: () => call('sound.copy', S.fx.sound),
  soundPreset: d => { S.fx.sound = { name: d.n, set: d.s }; render(); A.soundPlay() },
  tcSet: () => call('tc.set', S.fx.tc),
  tcCopy: () => call('tc.copy', S.fx.tc),
  tcPreset: d => { S.fx.tc.name = d.n; render(); A.tcSet() },
  sfx: d => call('screen.effect', { name: d.n, loop: S.fx.sfxLoop }),

  // vehicle
  vehSpawn: () => call('veh.spawn', pick(S.veh, ['model', 'warp', 'replace', 'maxed', 'plate']), r => { S.veh.recent = r; render() }),
  vehSpawnModel: d => { S.veh.model = d.m; A.vehSpawn() },
  vehColor: () => call('veh.action', { action: 'color', value: hexToRgb(S.veh.color) }),
  vehPlate: () => call('veh.action', { action: 'plate', value: S.veh.plate }),
  hFilter: () => { $('#hfields').innerHTML = hFields() },

  // world / self
  worldTime: () => call('world.time', { h: S.world.h, m: S.world.m }, THEN.world),
  worldTimeQuick: d => { S.world.h = +d.h; S.world.m = 0; A.worldTime() },
  worldDensity: () => call('world.density', { veh: S.world.veh, ped: S.world.ped }, THEN.world),
  worldDensityZero: () => { S.world.veh = 0; S.world.ped = 0; A.worldDensity() },
  worldClear: d => call('world.clear', { what: d.w, radius: S.world.radius }, () => toast('Cleared', 'ok')),
  blackout: () => call('world.blackout', { on: !S.world.state.blackout }, THEN.world),
  selfToggle: d => call('self.toggle', { key: d.k, on: !S.world.state[d.k] }, THEN.world),
  selfWeapon: () => call('self.action', { action: 'weapon', value: S.self.weapon }),
  selfModel: () => call('self.action', { action: 'model', value: S.self.model }),

  // overlays
  ovSet: () => call('overlay.set', pick(S.ov, ['hud', 'labels', 'labelTypes', 'labelRange', 'controls']), () => { renderOverlays(); render() }),
  ovType: d => { S.ov.labelTypes[d.k] = !S.ov.labelTypes[d.k]; A.ovSet() },

  // code
  luaRun: () => {
    const src = S.code.src
    store.set('console', src)
    call('lua.run', { code: src }, r => {
      Object.assign(S.code, { out: r.out, ok: r.ok, ms: r.ms || 0, ran: true })
      S.code.hist = [src, ...S.code.hist.filter(h => h !== src)].slice(0, 10)
      store.set('consoleHist', S.code.hist)
      render()
      const ta = $('#console'); if (ta) ta.focus()
    })
  },
  luaInsert: d => { const ta = $('#console'); if (!ta) return; const p = ta.selectionStart; ta.setRangeText(d.t, p, ta.selectionEnd, 'end'); S.code.src = ta.value; ta.focus() },
  luaHist: d => { S.code.src = S.code.hist[+d.i]; render() },

  // server
  serverLoad: () => {
    call('server.info', {}, r => { S.server.info = r; if (S.tab === 'server') render() })
    call('server.resources', {}, r => { S.server.list = r; if (S.tab === 'server') render() })
  },
  resFilter: () => render(),
  resAct: d => call('server.resourceAction', { name: d.n, action: d.a }, () => { toast(`${d.a} ${d.n}`, 'ok'); setTimeout(A.serverLoad, 1200) }),

  // utils
  hashOut: () => { $('#hashout').innerHTML = hashOut() },
  convOut: () => { $('#convout').innerHTML = convOut() },
  colorOut: () => { const el = $('#colorout'); if (el) el.innerHTML = colorOut(); $$('[data-model="util.color"]').forEach(i => { if (i !== document.activeElement) i.value = S.util.color }) },
  notesSave: () => store.set('notes', S.util.notes),
}

function refreshRecent() { api('placer.recent', {}, true).then(r => { S.placer.recent = r || [] }).catch(() => {}) }

function syncPc() {
  const c = S.placer.cur; if (!c) return
  $$('[data-pc]').forEach(el => { if (el !== document.activeElement) el.value = num(c[el.dataset.pc], el.dataset.pc.startsWith('r') ? 2 : 3) })
}

function onTabEnter() {
  if (S.tab === 'server' && !S.server.list) A.serverLoad()
  if (S.tab === 'placer') call('placer.sets', {}, r => { S.placer.sets = r || []; render() })
  if (S.tab === 'zones') call('zones.saved', {}, r => { S.zones.saved = r || []; render() })
  if (S.tab === 'world') call('world.state', {}, THEN.world)
}

// ───────────────────────────────────────────────────────────── events
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]')
  if (!t) return
  const fn = A[t.dataset.act]
  if (fn) { e.preventDefault(); fn(t.dataset, t, e) }
})

function readInput(el) {
  if (el.type === 'checkbox') return el.checked
  if (el.dataset.num !== undefined || el.type === 'range') return el.value === '' ? null : parseFloat(el.value)
  return el.value
}

document.addEventListener('input', e => {
  const el = e.target
  if (el.dataset.actInput && A[el.dataset.actInput]) return A[el.dataset.actInput](el.dataset, el)
  if (!el.dataset.model) return
  const v = readInput(el)
  set(el.dataset.model, v)
  $$(`[data-rv="${el.dataset.model}"]`).forEach(x => (x.textContent = v))
  if (el.dataset.instant !== undefined && el.dataset.on && A[el.dataset.on]) A[el.dataset.on](el.dataset, el)
})

document.addEventListener('change', e => {
  const el = e.target
  if (el.dataset.pc) {
    const v = parseFloat(el.value)
    if (!isNaN(v)) call('placer.set', { [el.dataset.pc]: v }, r => { S.placer.cur = r; syncPc() })
    return
  }
  if (el.dataset.hf) {
    call('handling.set', { field: el.dataset.hf, type: el.dataset.ht, value: el.value }, () => toast(`${el.dataset.hf} = ${el.value}`, 'ok'))
    return
  }
  if (!el.dataset.model) return
  set(el.dataset.model, readInput(el))
  if (el.dataset.instant === undefined && el.dataset.on && A[el.dataset.on]) A[el.dataset.on](el.dataset, el)
})

A.animScrub = (d, el) => api('anim.scrub', { time: parseFloat(el.value) }, true).catch(() => {})

document.addEventListener('keydown', e => {
  if (!S.visible || !S.focused) return
  const pal = !$('#palette').classList.contains('hidden')
  if (pal) return paletteKey(e)
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return openPalette() }
  if (e.key === 'Escape') { e.preventDefault(); return post('close') }
  if (e.key === S.cfg.openKey && !e.repeat) { e.preventDefault(); return post('unfocus') }
  const el = e.target
  if (el.id === 'console') {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); S.code.src = el.value; return A.luaRun() }
    if (e.key === 'Tab') { e.preventDefault(); el.setRangeText('    ', el.selectionStart, el.selectionEnd, 'end'); S.code.src = el.value }
    return
  }
  if (e.key === 'Enter' && el.dataset && el.dataset.enter && A[el.dataset.enter]) {
    e.preventDefault(); set(el.dataset.model, readInput(el)); A[el.dataset.enter]()
  }
})

// ───────────────────────────────────────────────────────────── palette
let palSel = 0, palItems = []
function paletteEntries() {
  const nav = TABS.map(([id, l, ic]) => ({ label: l, hint: 'Open tab', icon: ic, run: () => A.tab({ tab: id }) }))
  Object.entries(SUBS).forEach(([t, list]) => list.forEach(([s, l]) => nav.push({ label: `${TABS.find(x => x[0] === t)[1]} → ${l}`, hint: 'Open', icon: TABS.find(x => x[0] === t)[2], run: () => A.tab({ tab: t, sub: s }) })))
  const acts = [
    ['Start / stop freecam', 'video', () => A.freecamToggle()],
    ['Toggle inspector aim mode', 'scan', () => A.inspToggle()],
    ['Toggle prop placer', 'box', () => A.placerToggle()],
    ['Toggle zone drawing', 'zone', () => A.zoneToggle()],
    ['Teleport to waypoint', 'tp', () => call('pos.waypoint')],
    ['Go back (last teleport)', 'refresh', () => call('pos.back')],
    ['Copy coords as vec3', 'copy', () => call('pos.copy', { fmt: 'vec3' })],
    ['Copy coords as vec4', 'copy', () => call('pos.copy', { fmt: 'vec4' })],
    ['Copy coords as vector3', 'copy', () => call('pos.copy', { fmt: 'vector3' })],
    ['Copy aim point', 'target', () => call('pos.copyAim', { fmt: 'vec3' })],
    ['Toggle noclip', 'bolt', () => A.quick({ k: 'noclip' })],
    ['Toggle god mode', 'star', () => A.quick({ k: 'god' })],
    ['Fix my vehicle', 'car', () => A.quick({ k: 'fix' })],
    ['Delete my vehicle', 'trash', () => call('veh.action', { action: 'delete' })],
    ['Max mods on my vehicle', 'car', () => call('veh.maxMods')],
    ['Heal me', 'plus', () => call('self.action', { action: 'heal' })],
    ['Toggle coords HUD', 'pin', () => A.quick({ k: 'hud' })],
    ['Toggle entity labels', 'layers', () => A.quick({ k: 'labels' })],
    ['Clear area (all)', 'trash', () => A.quick({ k: 'clear' })],
    ['Stop all particles', 'stop', () => call('ptfx.stop', {}, THEN.loops)],
    ['Clear timecycle', 'x', () => call('tc.set', { name: '' })],
    ['Stop my animation', 'stop', () => call('anim.stop', { target: 'self' })],
    ['Time: noon', 'globe', () => call('world.time', { h: 12, m: 0 }, THEN.world)],
    ['Time: midnight', 'globe', () => call('world.time', { h: 0, m: 0 }, THEN.world)],
    ['Weather: extra sunny', 'globe', () => call('world.weather', { weather: 'EXTRASUNNY' }, THEN.world)],
    ['Release time & weather', 'refresh', () => { call('world.time', { clear: true }); call('world.weather', { clear: true }, THEN.world) }],
    ['Settings', 'wrench', () => A.settings()],
  ].map(([label, icon, run]) => ({ label, icon, run, hint: 'Action' }))
  const res = (S.server.list || []).filter(r => r.state === 'started').map(r => ({ label: `Restart ${r.name}`, icon: 'refresh', hint: 'Resource', run: () => A.resAct({ n: r.name, a: 'restart' }) }))
  return acts.concat(nav, res)
}
function openPalette() {
  $('#palette').classList.remove('hidden'); $('#palette').classList.add('flex')
  const i = $('#palette-input'); i.value = ''; palSel = 0; drawPalette(); i.focus()
}
function closePalette() { $('#palette').classList.add('hidden'); $('#palette').classList.remove('flex') }
function drawPalette() {
  const q = $('#palette-input').value.toLowerCase().trim()
  const words = q.split(/\s+/).filter(Boolean)
  palItems = paletteEntries().filter(x => words.every(w => x.label.toLowerCase().includes(w))).slice(0, 40)
  palSel = clamp(palSel, 0, Math.max(0, palItems.length - 1))
  $('#palette-list').innerHTML = palItems.length ? palItems.map((x, i) => `<div class="pal-item ${i === palSel ? 'sel' : ''}" data-pi="${i}">${I(x.icon, 'h-4 w-4 shrink-0 text-faint')}<span class="flex-1">${esc(x.label)}</span><span class="text-[11px] text-faint">${x.hint}</span></div>`).join('') : '<div class="p-4 text-center text-[12px] text-faint">Nothing found</div>'
  const sel = $('.pal-item.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' })
}
function paletteKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); return closePalette() }
  if (e.key === 'ArrowDown') { e.preventDefault(); palSel++; return drawPalette() }
  if (e.key === 'ArrowUp') { e.preventDefault(); palSel--; return drawPalette() }
  if (e.key === 'Enter') { e.preventDefault(); const it = palItems[palSel]; closePalette(); if (it) it.run() }
}
$('#palette-input').addEventListener('input', () => { palSel = 0; drawPalette() })
$('#palette-list').addEventListener('click', e => { const el = e.target.closest('[data-pi]'); if (!el) return; const it = palItems[+el.dataset.pi]; closePalette(); if (it) it.run() })
$('#palette').addEventListener('mousedown', e => { if (e.target.id === 'palette') closePalette() })

// ───────────────────────────────────────────────────────────── messages from Lua
const H = {
  visible: v => { S.visible = v; if (v) { render(); onTabEnter() } else closePalette(); applyPanelLayout(); renderOverlays() },
  focus: v => { S.focused = v; applyPanelLayout(); renderOverlays() },
  live: l => { S.live = l; if (S.visible) updateLive(); renderOverlays() },
  toast: d => toast(d.msg, d.kind),
  copy: d => doCopy(d.text, d.label),
  hints: list => { S.hints = list || []; renderOverlays() },
  crosshair: v => { S.crosshair = v; renderOverlays() },
  clean: v => { S.clean = v; renderOverlays(); applyPanelLayout() },
  'freecam.state': v => { S.freecam.active = v; if (S.visible) render() },
  'freecam.keys': k => { S.freecam.keys = k || []; if (S.visible && S.tab === 'freecam') render() },
  'inspect.live': d => {
    S.insp.live = d
    if (d.selected) S.insp.sel = d.selected
    if (S.visible && S.tab === 'inspector') {
      const a = $('#insp-live'); if (a) a.innerHTML = inspLive()
      const b = $('#insp-sel'); if (b && S.insp.sel) b.innerHTML = selKv(S.insp.sel)
    }
    renderOverlays()
  },
  'inspect.selected': d => { S.insp.sel = d; if (S.visible && S.tab === 'inspector') render() },
  'placer.state': r => { applyState('placer', r) },
  'placer.current': c => { S.placer.cur = c; if (S.visible && S.tab === 'placer') syncPc() },
  'zones.state': r => { Object.assign(S.zones, r); if (S.visible && S.tab === 'zones') render() },
  'zones.inside': v => { S.zones.inside = v; const el = $('[data-inside]'); if (el) { el.className = `badge ml-auto ${v ? 'bg-ok/15 text-ok' : 'bg-white/5 text-faint'}`; el.textContent = v ? 'you are inside' : 'outside' } },
  'controls.pressed': ids => {
    ids.forEach(id => { S.ov.pressed = [{ id }, ...S.ov.pressed.filter(p => p.id !== id)].slice(0, 14) })
    const el = $('#pressedlist'); if (el) el.innerHTML = pressedList()
    renderOverlays()
  },
}
window.addEventListener('message', e => { const m = e.data || {}; const h = H[m.action]; if (h) h(m.data) })

// scrubber poll
setInterval(() => {
  if (!S.visible || S.tab !== 'anim' || sub() !== 'anims') return
  api('anim.time', {}, true).then(t => {
    const was = S.anim.time
    S.anim.time = t
    const el = $('#scrub'); if (!el) return
    if (!was || was.playing !== t.playing || was.paused !== t.paused) el.innerHTML = scrubHtml()
    else if (t.playing) {
      const r = el.querySelector('input[type=range]')
      if (r && document.activeElement !== r) r.value = t.time
      const sp = el.querySelector('span.font-mono'); if (sp) sp.textContent = `${num(t.time * t.length, 2)} / ${num(t.length, 2)}s`
    }
  }).catch(() => {})
}, 250)

// ───────────────────────────────────────────────────────────── boot
async function boot() {
  const cfg = await post('ready')
  if (cfg && !cfg.ok && cfg.resource === undefined && cfg.err) return
  Object.assign(S.cfg, cfg || {})
  $('#version').textContent = 'v' + (S.cfg.version || '1.0.0')
  $$('[data-openkey]').forEach(e => (e.textContent = S.cfg.openKey))
  applyPanelLayout()
  call('loc.list', {}, r => { S.pos.locs = r || [] })
  call('world.state', {}, r => { S.world.state = r || {} })
  call('overlay.get', {}, r => { if (r) Object.assign(S.ov, { hud: r.hud, labels: r.labels, labelTypes: r.labelTypes, labelRange: r.labelRange, controls: r.controls }) })
  call('freecam.get', {}, r => { if (r) Object.assign(S.freecam, pick(r, ['active', 'speed', 'fov', 'roll', 'smooth', 'hideHud', 'freezePed', 'keys'])) })
  call('veh.recent', {}, r => { S.veh.recent = r || [] })
  refreshRecent()
}

// ───────────────────────────────────────────────────────────── browser preview mock
const MOCK = {
  post(name, body) {
    if (name === 'ready') return { resource: RES, openKey: 'F10', luaConsole: true, resourceControl: true, version: '1.0.0' }
    if (name === 'close' || name === 'unfocus') return true
    const fn = body.fn, a = body.args || {}
    const ok = data => ({ ok: true, data })
    const map = {
      'loc.list': [{ name: 'Mechanic shop', x: -205.5, y: -1312.4, z: 31.3, h: 90, street: 'Strawberry Ave' }, { name: 'Gang hideout', x: 105.5, y: -1940.6, z: 20.8, h: 45, street: 'Grove St' }],
      'world.state': { god: true, noclip: false, clock: { h: 14, m: 20 } },
      'overlay.get': { hud: true, labels: false, labelTypes: { CVehicle: true, CPed: true, CObject: false }, labelRange: 25, controls: false },
      'freecam.get': { active: false, speed: 1, fov: 50, roll: 0, smooth: true, hideHud: true, freezePed: true, keys: [] },
      'veh.recent': ['sultan', 'police3', 'adder'],
      'placer.recent': ['prop_tool_box_04', 'prop_cs_cardbox_01'],
      'placer.sets': [{ name: 'Mechanic workshop', count: 12 }],
      'zones.saved': [{ name: 'weed_field', shape: 'poly' }],
      'server.info': { players: 12, maxPlayers: 64, hostname: 'Koma DS · Dev', gameBuild: '3258', onesync: 'on', uptime: 15320, resources: 142 },
      'server.resources': [{ name: 'es_extended', state: 'started', version: '1.12.4', author: 'ESX-Framework' }, { name: 'kd_devtools', state: 'started', version: '1.0.0', author: 'Koma Development' }, { name: 'kd_polititablet', state: 'started', version: '2.0.0', author: 'Koma Development' }, { name: 'ox_lib', state: 'started', version: '3.30.0', author: 'Overextended' }, { name: 'old_garage', state: 'stopped', version: '', author: '' }],
      'lua.run': { ok: true, out: 'vector3(195.17, -933.77, 29.7)\n1885233650', ms: 1 },
    }
    if (fn in map) return ok(map[fn])
    if (fn === 'freecam.toggle') return ok(!S.freecam.active)
    if (fn === 'inspect.toggle') return ok(!!a.on)
    if (fn === 'world.state' || fn === 'self.toggle') return ok({ ...S.world.state, [a.key]: a.on })
    return ok(null)
  },
}

boot()
if (!IN_GAME) {
  // preview: show the panel with sample data
  const params = new URLSearchParams(location.search)
  if (params.get('tab')) { S.tab = params.get('tab'); if (params.get('sub')) S.sub[S.tab] = params.get('sub') }
  document.body.style.background = params.get('bg') === '0' ? 'transparent' : 'linear-gradient(135deg,#3b4a5a,#7a8a74 55%,#c9a77a)'
  setTimeout(() => {
    H.visible(true); H.focus(true)
    if (S.tab === 'inspector') {
      S.insp.active = true
      S.insp.sel = { handle: 182530, type: 'Vehicle', model: -1622444098, modelU: 2672523198, modelHex: '0x9F4B77BE', name: 'police3', coords: { x: 432.11, y: -1015.4, z: 28.7 }, heading: 91.2, rot: { x: 0.4, y: -0.1, z: 91.2 }, size: { x: 2.1, y: 5.0, z: 1.6 }, health: 1000, maxHealth: 1000, frozen: false, mission: true, visible: true, collision: true, alpha: 255, lod: 500, dist: 6.2, networked: true, netId: 1042, owner: 3, ownerName: 'OnkelKoma', interior: 0, attached: false, plate: 'LSPD 042', label: 'Police Cruiser', class: 18, engine: 1000, body: 987, script: 'kd_polititablet' }
      S.insp.live = { hover: S.insp.sel, hit: { pos: { x: 431.9, y: -1014.2, z: 29.4 }, normal: { x: 0, y: 0.1, z: 0.99 }, material: -1595148316, dist: 6.4 } }
      render()
    }
    H.live({ x: 195.172, y: -933.771, z: 29.701, h: 144.5, street: 'Vespucci Blvd', cross: 'San Andreas Ave', zone: 'Legion Square', zoneCode: 'LEGSQU', interior: 0, fps: 144, clock: '14:20', serverId: 3, cam: { x: 192.1, y: -930.4, z: 31.5, rx: -8, rz: 144, fov: 50 }, vehicle: { display: 'SULTAN', label: 'Sultan', plate: 'KD DEV', class: 4, speed: 87.4, rpm: 0.62, gear: 3, engine: 1000, body: 942, tank: 1000, fuel: 74.5, netId: 812, perf: { t100: 5.42, top: 141 } } })
    H.hints(params.get('hints') ? [['W A S D', 'move'], ['Q / E', 'down / up'], ['Shift', 'fast'], ['X', 'copy camera']] : [])
  }, 50)
}
})()
