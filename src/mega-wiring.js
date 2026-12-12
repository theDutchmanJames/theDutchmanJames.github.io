// SlotForge Mega wiring designer (timing/wiring/). Choose the lanes and the parts; this draws the wiring diagram, the pin map and the parts.
// The pin rules are a copy of SlotForge Timing's "Start from the guide" (renderer/megalink.ts, layout/variantOf/problemsOf/layoutName/guideStep),
// so the website and the app give every choice the same pins. scripts/check.mjs compares the two for all 1,024 choices.
(function (root) {
 'use strict';
 const MAX_LANES = 16;
 const SECTOR1_8 = ['D50', 'D51', 'D52', 'D53', 'D10', 'D11', 'D12', 'D13'],
  SECTOR2_8 = ['D2', 'D3', 'D18', 'D19', 'D20', 'D21', 'D14', 'D15'],
  FINISH_9_16 = ['D50', 'D51', 'D52', 'D53', 'D10', 'D11', 'D12', 'D13'];
 const PART_KEYS = ['sectors', 'laneCalls', 'central', 'yellow', 'startLight', 'flags'];

 // ── The pins (as SlotForge Timing) ─────────────────────────────────────────
 function variantOf(lanes, parts) {
  if (lanes > 8) return 'expert';
  if (parts.sectors && lanes > 2) return 'sectors';
  return 'standard';
 }
 function problemsOf(lanes, parts) {
  const out = [];
  if (!(lanes >= 1 && lanes <= MAX_LANES)) out.push('Choose 1 to 16 lanes.');
  if (parts.sectors && lanes > 8) out.push('Sector timing works up to 8 lanes: every fast pin of the Mega is in use then.');
  return out;
 }
 function layout(lanesIn, parts = {}) {
  const lanes = Math.max(1, Math.min(MAX_LANES, Math.floor(Number(lanesIn)) || 2)),
   v = variantOf(lanes, parts),
   out = {},
   set = (pin, role, arg = 0) => { out[pin] = {role, arg, flags: 0}; };
  for (let n = 1; n <= lanes; n++) {
   set(n <= 8 ? 'A' + (7 + n) : FINISH_9_16[n - 9], 'finish', n);
   if (parts.laneCalls) set(n <= 8 ? 'D' + (39 + n) : 'A' + (n - 9), 'lanecall', n);
   if (parts.sectors && lanes <= 8) {
    if (v === 'standard') {
     set('A' + (10 + (n - 1) * 2), 'sector1', n);
     set('A' + (11 + (n - 1) * 2), 'sector2', n);
    } else {
     set(SECTOR1_8[n - 1], 'sector1', n);
     set(SECTOR2_8[n - 1], 'sector2', n);
    }
   }
  }
  const moved = v !== 'standard';
  if (parts.central) set(v === 'sectors' ? 'D35' : 'D2', 'central');
  if (parts.yellow) set(v === 'sectors' ? 'D36' : 'D3', 'yellow');
  if (parts.central || parts.laneCalls) set('D24', 'power');
  if (parts.yellow) set('D25', 'full');
  if (parts.startLight) {
   const b = moved ? 26 : 4;
   set('D' + b, 'greens');
   set('D' + (b + 1), 'yellows');
   for (let r = 1; r <= 5; r++) set('D' + (b + 1 + r), 'red', r);
  }
  if (parts.flags) {
   set(moved ? 'D33' : 'D11', 'flagred');
   set(moved ? 'D34' : 'D12', 'flagyellow');
  }
  return out;
 }
 function layoutName(lanes, parts = {}) {
  const bits = [`${lanes}-Lane Laptiming`];
  if (parts.sectors) bits.push('Sectors');
  if (parts.laneCalls) bits.push('Lane Calls');
  if (parts.central) bits.push('Central Call');
  if (parts.yellow) bits.push('Yellow Call');
  if (parts.startLight) bits.push('Startlights');
  if (parts.flags) bits.push('Flags');
  return bits.join(', ');
 }
 function guideStep(lanes, parts = {}) {
  const key = PART_KEYS.map(k => (parts[k] ? 1 : 0)).join('');
  if (lanes === 2) {
   const two = {'000000': '1', '001000': '2', '101000': '2B', '001100': '3', '101100': '3B', '011100': '4', '011110': '6', '111110': '6B', '011111': '8', '111111': '8B'};
   return two[key] || '';
  }
  if ([3, 4, 6, 8].includes(lanes)) {
   if (key === '011100') return `4 on ${lanes} lanes`;
   if (key === '011111') return `8 on ${lanes} lanes`;
   if (lanes === 8 && key === '111111') return 'Sector timing, eight lanes';
  }
  if (lanes === 16 && key === '011111') return '10 and 11 (expert)';
  return '';
 }
 const ROLE = {finish: 'Finish line', sector1: 'End of sector 1', sector2: 'End of sector 2', central: 'Central call', yellow: 'Yellow flag button', lanecall: 'Lane call', power: 'Relay A · track power', full: 'Relay B · full voltage', greens: 'Start light · greens', yellows: 'Start light · yellows', red: 'Start light · red', flagred: 'Flag lights · red', flagyellow: 'Flag lights · yellow'};
 function roleLabel(p) {
  if (['finish', 'sector1', 'sector2', 'lanecall'].includes(p.role)) return `Lane ${p.arg} · ${ROLE[p.role].toLowerCase()}`;
  if (p.role === 'red') return `${ROLE.red} ${p.arg}`;
  return ROLE[p.role];
 }

 // ── Power and parts ────────────────────────────────────────────────────────
 // Guide section 09: the Mega about 80 mA, each IR pair about 25 mA, each relay coil about 70 mA; USB gives 500 mA, keep under about 450.
 function plan(lanes, parts) {
  const v = variantOf(lanes, parts),
   groups = lanes > 8 ? 2 : 1,
   relA = !!(parts.central || parts.laneCalls),
   relB = !!parts.yellow,
   relays = (relA ? 1 : 0) + (relB ? 1 : 0),
   pairs = lanes * (parts.sectors && lanes <= 8 ? 3 : 1),
   usb = 80 + pairs * 25 + relays * 70;
  const adapters = groups === 2 ? 2 : usb > 450 ? 1 : 0;
  const perGroup = g => {
   const n = groups === 2 ? (g === 0 ? 8 : lanes - 8) : lanes;
   return n * (parts.sectors && lanes <= 8 ? 3 : 1) * 25 + relays * 70;
  };
  return {v, groups, relA, relB, relays, pairs, usb, adapters, perGroup, lights: !!(parts.startLight || parts.flags)};
 }
 function shoppingList(lanes, parts, alt = {}) {
  const P = plan(lanes, parts), g = P.groups, rows = [];
  const add = (qty, what, note = '') => qty && rows.push({qty, what, note});
  add(1, 'Arduino Mega 2560 and a USB A-to-B cable', 'Runs the SlotForge Mega sketch, from SlotForge Timing.');
  add(P.pairs, 'IR break-beam pair (emitter and receiver)', (parts.sectors ? 'Three per lane: start/finish and the end of sectors 1 and 2.' : 'One per lane, at the start/finish line.') + (alt.slot ? ' Mounted across the slot, under the track: no bridge.' : ' Emitter in a bridge above, receiver in the track.'));
  add(P.pairs, '4.7 kΩ resistor', 'A pull-up on every receiver, white to red: no false laps.');
  if (parts.laneCalls) add(lanes, 'Momentary push button, 1 NO', 'The lane call at each driver station.');
  if (parts.central) add(1, 'Latching mushroom button, red, 1 NO + 1 NC', g === 2 ? 'The central call, with a second NC block for group 2.' : 'The central call: the race director’s stop.');
  if (parts.yellow) add(1, 'Latching mushroom button, yellow, 1 NO', 'The yellow flag button.');
  add(P.relays * g, '5 V relay module, 10 A contacts', [P.relA ? 'Relay A cuts the track' : '', P.relB ? 'Relay B picks full or reduced voltage' : ''].filter(Boolean).join('; ') + (g === 2 ? ', in each group.' : '.'));
  const buckSize = lanes <= 4 ? 'An 8 A class buck (XL4016) is enough on up to 4 lanes.' : '20 A class: under the yellow flag every car runs through it.';
  if (parts.yellow) add(g, alt.dial ? 'Buck converter with an external potentiometer on wires, and a knob' : 'Adjustable buck converter', alt.dial ? `Sets the yellow flag speed with one turn of a dial on the control desk. ${buckSize}` : `Sets the yellow flag voltage. ${buckSize}`);
  add(g, 'Lab supply, 0–30 V, 10 A, with a fuse', g === 2 ? 'One per group of eight lanes.' : 'Your track power.');
  const mods = alt.mosfet ? (parts.startLight ? 2 : 0) + (parts.flags ? 1 : 0) : 0;
  if (mods) add(mods, '4-channel MOSFET module (IRF540, 5–20 V)', `Such as Tinytronics 002039. ${[parts.startLight ? 'Two switch the start light' : '', parts.flags ? 'one the flag lights' : ''].filter(Boolean).join(', ').replace(/^o/, 'O')}.`);
  if (parts.startLight) {
   if (!alt.mosfet) add(1, 'ULN2803A driver board, 8 channels', 'Switches the start light lamps.');
   add(10, 'Pre-wired 12 V LED, 5 mm', 'The bridge: 3 yellow, 2 green and 5 red.');
  }
  if (parts.flags) {
   if (!alt.mosfet) add(2, 'MOSFET switch module, D4184 type', 'One for the red flags, one for the yellow.');
   add('2–20 each', 'Pre-wired 12 V LED, 5 mm, red and yellow', 'The flag lights beside the track.');
   add(2, '2-core cable, 0.75 mm², the length of the track', 'One per flag colour.');
  }
  if (P.lights) add(1, '12 V adapter, 2 A', 'For the lights only.');
  if (P.adapters) add(P.adapters, 'Regulated 5 V adapter, 2 A, with a screw-terminal jack', P.adapters === 2 ? 'One per group: sensors, buttons and relay coils.' : 'Sensors, buttons and relay coils: more than USB can give.');
  add('a few', 'Lever connectors (5-way)', 'Every 5 V and GND joint. No soldering.');
  if (lanes >= 6 || P.v !== 'standard') add(1, 'Screw terminal shield for the Mega', 'Optional: keeps the Mega end tidy.');
  return rows;
 }

 // ── The diagram ────────────────────────────────────────────────────────────
 const DARK = {bg: '#171b20', panel: '#1d2228', line: '#2c333d', box: '#20252c', boxLine: '#3a424d', text: '#e8e6e1', muted: '#98a0ab', dim: '#6b7380', red5: '#e5484d', gnd: '#4f8fe0', sig: '#e8e6e1', relay: '#f0b429', track: '#d946c8', ctrl: '#e7b416', neg: '#9aa0a8', v12: '#f59e0b', lamp: '#a78bfa', mega: '#0d6e6c', pin: '#d4a017', term: '#2f7a55', head: '#f06b6f', well: '#111418', wellLine: '#2f363f', termText: '#c9ccd1', termLine: '#7fd1a8', emit: '#3a1d22', emitText: '#fca5a5', recv: '#f87171', fuse: '#2a2f37', raceBox: '#21262d', usb: '#cfd3d8', megaLine: '#0a4f4d', megaSub: '#cfeeed', railA: '#c8ccd2', railB: '#8a9099', redText: '#f87171', yelText: '#f5c542'};
 const LIGHT = {bg: '#fafaf9', panel: '#f5f5f4', line: '#e7e5e4', box: '#ffffff', boxLine: '#d6d3d1', text: '#1c1917', muted: '#57534e', dim: '#78716c', red5: '#dc2626', gnd: '#2563eb', sig: '#44403c', relay: '#d97706', track: '#c026d3', ctrl: '#ca8a04', neg: '#a8a29e', v12: '#ea580c', lamp: '#7c3aed', mega: '#0f766e', pin: '#d4a017', term: '#dcfce7', head: '#c92424', well: '#e7e5e4', wellLine: '#d6d3d1', termText: '#44403c', termLine: '#16a34a', emit: '#fee2e2', emitText: '#b91c1c', recv: '#dc2626', fuse: '#fdf4ff', raceBox: '#fafaf9', usb: '#78716c', megaLine: '#115e59', megaSub: '#ccfbf1', railA: '#78716c', railB: '#a8a29e', redText: '#b91c1c', yelText: '#a16207'};
 let C = DARK;
 const FONT = "'Barlow Condensed','Arial Narrow',Arial,sans-serif", SANS = "system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
 const W = 1300, MX0 = 676, MX1 = 776, MTOP = 70, RED_BUS = 602, BLUE_BUS = 616, FEED_X = 250, NEG_X = 264, RX0 = 800, RX1 = 1284;
 const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

 function draw(lanes, parts, theme = 'dark', alt = {}) {
  C = theme === 'light' ? LIGHT : DARK;
  const P = plan(lanes, parts), lay = layout(lanes, parts), pinOf = {};
  Object.entries(lay).forEach(([pin, p]) => { pinOf[p.role + (p.arg ? ':' + p.arg : '')] = pin; });
  const s = [], top = [], pinsL = [], pinsR = [];
  const path = (pts, color, w = 2, dash = '', extra = '') => s.push(`<path d="M${pts.map(p => p.join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round" stroke-linecap="${dash ? 'butt' : 'round'}"${extra}/>`);
  const dot = (x, y, color) => s.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="${color}"/>`);
  const text = (x, y, t, {size = 10, color = C.muted, anchor = 'start', weight = 400, font = SANS, italic = false, spacing = 0} = {}) => s.push(`<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''}${spacing ? ` letter-spacing="${spacing}"` : ''}>${esc(t)}</text>`);
  const caps = (x, y, t, color = C.head, size = 10) => text(x, y, t.toUpperCase(), {size, color, weight: 700, spacing: 1.6});
  const term = (x, y, label = '', side = 'left') => {
   s.push(`<rect x="${x - 3.5}" y="${y - 3.5}" width="7" height="7" rx="1.5" fill="${C.term}" stroke="${C.termLine}" stroke-width="1"/>`);
   if (label) text(side === 'left' ? x + 8 : x - 8, y + 3.4, label, {size: 9, color: C.termText, anchor: side === 'left' ? 'start' : 'end'});
  };
  const box = (x, y, w, h, title, sub = '', stroke = C.boxLine, tx = x + w / 2) => {
   s.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${C.box}" stroke="${stroke}" stroke-width="1.3"/>`);
   if (title) text(tx, y + h / 2 + (sub ? -1 : 5), title, {size: 16, color: C.text, anchor: 'middle', weight: 700, font: FONT, italic: true});
   if (sub) text(tx, y + h / 2 + 13, sub, {size: 9, color: C.muted, anchor: 'middle'});
  };
  const pinL = (pin, y) => pinsL.push({pin, y});
  const pinR = (pin, y) => pinsR.push({pin, y});
  const lamp = (x, y, color) => s.push(`<circle cx="${x}" cy="${y}" r="8" fill="${C.well}"/><circle cx="${x}" cy="${y}" r="5.6" fill="${color}"/><circle cx="${x - 1.8}" cy="${y - 1.8}" r="1.6" fill="#fff" opacity=".45"/>`);

  // ── Track side, one block per group of up to eight lanes ──
  let y0 = 80, hardCutA = null, adapterFeed = null, d24 = null, d25 = null;
  for (let g = 0; g < P.groups; g++) {
   const from = g * 8 + 1, to = P.groups === 2 ? (g === 0 ? 8 : lanes) : lanes, two = P.groups === 2, gs = two ? ` ${g + 1}` : '';
   const panelTop = y0, base = y0 + 8;
   const powerH = P.relB ? 222 : P.relA ? 136 : 104;
   const adapter = P.adapters > 0;
   // lab supply and fuse
   caps(40, base + 18, `Track side · Lab supply${gs}${two ? ` · group ${g + 1}, lanes ${from}–${to}` : ''}`);
   caps(40, base + 34, 'Power', C.head, 9);
   box(40, base + 44, 180, 56, `LAB SUPPLY${gs}`, '0–30 V · 10 A, limit set');
   term(220, base + 58, '+', 'right'); term(220, base + 88, '−', 'right');
   s.push(`<rect x="270" y="${base + 51}" width="40" height="14" rx="3" fill="${C.fuse}" stroke="${C.track}" stroke-width="1.2"/>`);
   text(290, base + 61, 'FUSE', {size: 8, color: C.text, anchor: 'middle', weight: 700});
   path([[224, base + 58], [270, base + 58]], C.track, 5);
   let feedTop;
   const A = {x: 420, y: base + 40}, B = {x: 420, y: base + 128};
   if (P.relA) {
    box(A.x, A.y, 150, 72, `RELAY A${gs ? gs.trim() : ''}`, 'track call');
    term(A.x, A.y + 16, 'COM'); term(A.x, A.y + 36, 'NO'); term(A.x, A.y + 56, 'NC');
    term(A.x + 150, A.y + 16, 'IN', 'right'); term(A.x + 150, A.y + 36, 'VCC', 'right'); term(A.x + 150, A.y + 56, 'GND', 'right');
    text(A.x, A.y - 6, '◀ TRACK SIDE', {size: 7.5, color: C.track, weight: 700}); text(A.x + 150, A.y - 6, 'MEGA SIDE ▶', {size: 7.5, color: C.track, weight: 700, anchor: 'end'});
    path([[310, base + 58], [395, base + 58], [395, A.y + 16], [A.x - 4, A.y + 16]], C.track, 5);
   }
   if (P.relB) {
    box(B.x, B.y, 150, 72, `RELAY B${gs ? gs.trim() : ''}`, 'yellow flag');
    term(B.x, B.y + 16, 'NO'); term(B.x, B.y + 36, 'NC'); term(B.x, B.y + 56, 'COM');
    term(B.x + 150, B.y + 16, 'IN', 'right'); term(B.x + 150, B.y + 36, 'VCC', 'right'); term(B.x + 150, B.y + 56, 'GND', 'right');
    text(B.x + 75, B.y + 86, 'NO = full voltage · NC = reduced', {size: 8.5, color: C.muted, anchor: 'middle'});
    const K = {x: 290, y: base + 140};
    box(K.x, K.y, 96, 52, `BUCK${gs}`, '');
    if (alt.dial) {
     s.push(`<circle cx="${K.x + 48}" cy="${K.y + 12}" r="6.5" fill="${C.well}" stroke="${C.v12}" stroke-width="1.6"/><path d="M${K.x + 48} ${K.y + 12}l3.5 -4" stroke="${C.v12}" stroke-width="1.6" stroke-linecap="round"/>`);
     text(K.x + 48, K.y - 5, 'dial: the yellow flag speed', {size: 8, color: C.v12, anchor: 'middle', weight: 600});
    }
    term(K.x, K.y + 14, 'IN+'); term(K.x, K.y + 40, 'IN−'); term(K.x + 96, K.y + 14, 'OUT+', 'right'); term(K.x + 96, K.y + 40, 'OUT−', 'right');
    // full voltage into Relay B NO and the buck's IN+: from Relay A NO, or straight from the fuse
    const srcPts = P.relA ? [[A.x - 4, A.y + 36], [404, A.y + 36]] : [[310, base + 58], [404, base + 58]];
    path([...srcPts, [404, B.y + 16], [B.x - 4, B.y + 16]], C.track, 5);
    path([[404, base + 120], [278, base + 120], [278, K.y + 14], [K.x - 4, K.y + 14]], C.track, 5);
    dot(404, base + 120, C.track);
    path([[K.x + 100, K.y + 14], [410, K.y + 14], [410, B.y + 36], [B.x - 4, B.y + 36]], C.track, 4, '6 4');
    path([[B.x - 4, B.y + 56], [398, B.y + 56], [398, base + powerH - 8], [FEED_X, base + powerH - 8]], C.track, 5);
    feedTop = base + powerH - 8;
    path([[K.x - 4, K.y + 40], [NEG_X, K.y + 40]], C.neg, 4); dot(NEG_X, K.y + 40, C.neg);
    path([[K.x + 100, K.y + 40], [K.x + 108, K.y + 40], [K.x + 108, K.y + 62], [NEG_X, K.y + 62]], C.neg, 4); dot(NEG_X, K.y + 62, C.neg);
   } else if (P.relA) {
    path([[A.x - 4, A.y + 36], [404, A.y + 36], [404, base + powerH - 8], [FEED_X, base + powerH - 8]], C.track, 5);
    feedTop = base + powerH - 8;
   } else {
    path([[310, base + 58], [322, base + 58], [322, base + 80], [FEED_X, base + 80]], C.track, 5);
    feedTop = base + 80;
   }
   // relay coils: IN to D24/D25, VCC from 5 V (Relay A through the central call's NC), GND
   let redTop = Infinity;
   if (P.relA) {
    const yIn = A.y + 16;
    if (g === 0) { path([[A.x + 154, yIn], [MX0, yIn]], C.relay, 2, '6 4'); pinL(pinOf.power, yIn); d24 = yIn; }
    else { path([[A.x + 154, yIn], [644, yIn], [644, d24]], C.relay, 2, '6 4'); dot(644, d24, C.relay); }
    if (parts.central) {
     if (g === 0) { path([[A.x + 154, A.y + 36], [588, A.y + 36], [588, 52]], C.red5, 1.8, '1.5 3.5'); hardCutA = 588; }
     else { path([[A.x + 154, A.y + 36], [584, A.y + 36]], C.red5, 1.8, '1.5 3.5'); text(A.x + 75, A.y - 18, 'hard cut: central call NC 2 → Relay A2 VCC', {size: 8.5, color: C.red5, anchor: 'middle'}); }
    } else { path([[A.x + 154, A.y + 36], [RED_BUS, A.y + 36]], C.red5, 2); dot(RED_BUS, A.y + 36, C.red5); redTop = Math.min(redTop, A.y + 36); }
    path([[A.x + 154, A.y + 56], [BLUE_BUS, A.y + 56]], C.gnd, 2); dot(BLUE_BUS, A.y + 56, C.gnd);
    if (parts.central && g === 0) text(A.x + 75, A.y - 18, 'hard cut: central call NC → Relay A VCC', {size: 8.5, color: C.red5, anchor: 'middle'});
   }
   if (P.relB) {
    const yIn = B.y + 16;
    if (g === 0) { path([[B.x + 154, yIn], [MX0, yIn]], C.relay, 2, '6 4'); pinL(pinOf.full, yIn); d25 = yIn; }
    else { path([[B.x + 154, yIn], [652, yIn], [652, d25]], C.relay, 2, '6 4'); dot(652, d25, C.relay); }
    path([[B.x + 154, B.y + 36], [RED_BUS, B.y + 36]], C.red5, 2); dot(RED_BUS, B.y + 36, C.red5); redTop = Math.min(redTop, B.y + 36);
    path([[B.x + 154, B.y + 56], [BLUE_BUS, B.y + 56]], C.gnd, 2); dot(BLUE_BUS, B.y + 56, C.gnd);
   }
   // the Mega's 5V and GND (with a 5 V adapter only GND: its − joins the Mega's GND)
   const y5 = base + powerH - 30;
   if (!adapter) { path([[MX0, y5], [RED_BUS, y5]], C.red5, 2); pinL('5V', y5); redTop = Math.min(redTop, y5); }
   path([[MX0, y5 + 14], [BLUE_BUS, y5 + 14]], C.gnd, 2); pinL('GND', y5 + 14);
   let blueTop = Math.min(P.relA ? A.y + 56 : Infinity, P.relB ? B.y + 56 : Infinity, y5 + 14);
   // lanes
   const lanesTop = base + powerH + (parts.sectors && lanes <= 8 ? 34 : 20);
   caps(300, lanesTop - (parts.sectors && lanes <= 8 ? 22 : 4), 'Lanes · one row per lane', C.head, 9);
   let y = lanesTop + 4, lastPower = 0, lastBrake = 0, lastRed = 0, lastBlue = 0;
   for (let n = from; n <= to; n++) {
    const sig = [['finish', 530]];
    if (parts.sectors && lanes <= 8) sig.push(['sector1', 380], ['sector2', 455]);
    const rt = y;
    // station: controller (Power, Track, Brake) and the lane call button
    box(40, rt + 4, 150, 42, '', '');
    text(parts.laneCalls ? 120 : 108, rt + 24, `STATION ${n}`, {size: 13, color: C.text, anchor: 'middle', weight: 700, font: FONT, italic: true});
    text(parts.laneCalls ? 120 : 108, rt + 36, parts.laneCalls ? 'controller + lane call' : 'controller', {size: 8, color: C.muted, anchor: 'middle'});
    term(190, rt + 12, 'Power', 'right'); term(190, rt + 25, 'Track', 'right'); term(190, rt + 38, 'Brake', 'right');
    path([[FEED_X, rt + 12], [194, rt + 12]], C.track, 4); dot(FEED_X, rt + 12, C.track); lastPower = rt + 12;
    path([[194, rt + 25], [282, rt + 25], [282, rt + 19], [300, rt + 19]], C.ctrl, 3);
    path([[194, rt + 38], [NEG_X, rt + 38]], C.neg, 3.5); dot(NEG_X, rt + 38, C.neg); lastBrake = rt + 38;
    path([[300, rt + 30], [290, rt + 30], [290, rt + 38]], C.neg, 3); dot(290, rt + 38, C.neg);
    // the lane: rail A (from the controller) and rail B (to the lab supply's −)
    s.push(`<rect x="296" y="${rt + 12}" width="270" height="26" rx="4" fill="${C.well}" stroke="${C.wellLine}"/>`);
    path([[300, rt + 19], [562, rt + 19]], C.railA, 2.4); path([[300, rt + 30], [562, rt + 30]], C.railB, 2.4);
    text(304, rt + 9, `L${n}`, {size: 10, color: C.text, weight: 700, font: FONT, italic: true});
    // sensors: emitter above (5 V), receiver in the track (GND, signal to the Mega)
    const xs = sig.map(([, x]) => x);
    path([[Math.min(...xs), rt + 3], [RED_BUS, rt + 3]], C.red5, 1.8); dot(RED_BUS, rt + 3, C.red5); lastRed = rt + 3; redTop = Math.min(redTop, rt + 3);
    path([[Math.min(...xs), rt + 44], [BLUE_BUS, rt + 44]], C.gnd, 1.8); dot(BLUE_BUS, rt + 44, C.gnd); lastBlue = rt + 44;
    sig.forEach(([role, x], k) => {
     const sy = rt + 54 + k * 14;
     s.push(`<rect x="${x - 9}" y="${rt - 2}" width="18" height="11" rx="2" fill="${C.emit}" stroke="${C.red5}" stroke-width="1"/>`);
     text(x, rt + 6, 'E', {size: 7.5, color: C.emitText, anchor: 'middle', weight: 700});
     path([[x, rt + 9], [x, rt + 21]], C.recv, 1, '1.5 2');
     s.push(`<circle cx="${x}" cy="${rt + 25}" r="4.3" fill="${C.well}" stroke="${C.recv}" stroke-width="1.4"/><circle cx="${x}" cy="${rt + 25}" r="1.4" fill="${C.recv}"/>`);
     path([[x - 3, rt + 29], [x - 3, rt + 44]], C.gnd, 1.4);
     path([[x + 3, rt + 29], [x + 3, sy], [MX0, sy]], C.sig, 1.6);
     pinL(pinOf[role + ':' + n], sy);
     if (role !== 'finish') text(x, rt - 6, role === 'sector1' ? 'end sector 1' : 'end sector 2', {size: 7.5, color: C.emitText, anchor: 'middle', weight: 700});
     else if (sig.length > 1) text(x, rt - 6, 'start/finish', {size: 7.5, color: C.emitText, anchor: 'middle', weight: 700});
    });
    let rowH = 52 + sig.length * 14;
    if (parts.laneCalls) {
     const ly = rt + 54 + sig.length * 14;
     s.push(`<circle cx="56" cy="${rt + 25}" r="6.5" fill="#22c55e" stroke="#14532d" stroke-width="2"/>`);
     path([[52, rt + 31], [52, ly], [MX0, ly]], C.sig, 1.6, '5 3.5');
     path([[60, rt + 31], [60, ly + 5], [BLUE_BUS, ly + 5]], C.gnd, 1.6); dot(BLUE_BUS, ly + 5, C.gnd); lastBlue = ly + 5;
     pinL(pinOf['lanecall:' + n], ly);
     rowH += 14;
    }
    y += rowH + 6;
   }
   // buses
   let bottom = y;
   if (adapter) {
    const ay = bottom + 4;
    box(430, ay, 140, 46, `5 V ADAPTER${two ? ' ' + (g + 1) : ''}`, 'regulated · 2 A');
    term(570, ay + 15, '+', 'right'); term(570, ay + 32, '−', 'right');
    path([[574, ay + 15], [RED_BUS, ay + 15]], C.red5, 2); path([[574, ay + 32], [BLUE_BUS, ay + 32]], C.gnd, 2);
    text(500, ay + 60, 'never into the Mega’s 5V pin', {size: 8.5, color: C.red5, anchor: 'middle'});
    lastRed = ay + 15; lastBlue = ay + 32;
    if (g === 0) adapterFeed = redTop;
    bottom = ay + 66;
   }
   path([[FEED_X, feedTop], [FEED_X, lastPower]], C.track, 5);
   path([[NEG_X, base + 88], [NEG_X, lastBrake]], C.neg, 4); path([[224, base + 88], [NEG_X, base + 88]], C.neg, 4);
   path([[RED_BUS, redTop], [RED_BUS, lastRed]], C.red5, 2);
   path([[BLUE_BUS, blueTop], [BLUE_BUS, lastBlue]], C.gnd, 2);
   text(40, bottom + 6, '⚠ Fit a 4.7 kΩ pull-up on every receiver (white → red)', {size: 9, color: C.red5, weight: 600});
   text(330, bottom + 6, alt.slot ? 'E + ◉ = IR pair across the slot, under the track: the guide blade breaks the beam' : 'E = IR emitter, above the track, facing down · ◉ = IR receiver in the track, facing up', {size: 8.5, color: C.dim});
   top.push(`<rect x="22" y="${panelTop}" width="${640 - 22}" height="${bottom + 16 - panelTop}" rx="12" fill="${C.panel}" stroke="${C.line}"/>`);
   y0 = bottom + 34;
  }
  const leftBottom = y0 - 34 + 16;

  // ── Race control and extras ──
  let ry = MTOP + 30;
  box(1110, MTOP + 8, 160, 52, 'PC', 'SlotForge Timing');
  path([[1190, MTOP + 8], [1190, 40], [MX0 + 50, 40], [MX0 + 50, MTOP - 4]], C.sig, 2);
  text(1196, 50, 'USB', {size: 8.5, color: C.text, weight: 700});
  s.push(`<rect x="${MX0 + 38}" y="${MTOP - 8}" width="24" height="12" rx="2" fill="${C.usb}"/>`);
  let gndRace = null;
  if (parts.central || parts.yellow) {
   caps(RX0 + 26, ry + 14, 'Race control · at the race director', C.head, 9);
   let by = ry + 26;
   const blues = [];
   if (parts.central) {
    const two = P.groups === 2, h = two ? 112 : 84;
    box(880, by, 200, h, 'CENTRAL CALL', two ? 'latching · 2 NC + 1 NO' : 'latching · 1 NC + 1 NO', C.boxLine, 990);
    lamp(1060, by + 22, '#ef4444');
    const ncIn = by + 14, ncOut = by + 28;
    term(880, ncIn, two ? 'NC 1' : 'NC'); term(880, ncOut, two ? 'NC 1' : 'NC');
    // 5 V into the NC: the Mega's 5V, or 5 V adapter 1
    if (P.adapters) {
     path([[RED_BUS, adapterFeed], [RED_BUS - 6, adapterFeed], [RED_BUS - 6, 46], [856, 46], [856, ncIn], [876, ncIn]], C.red5, 2);
    } else { path([[MX1, ncIn], [876, ncIn]], C.red5, 2); pinR('5V', ncIn); }
    if (hardCutA) path([[876, ncOut], [846, ncOut], [846, 52], [hardCutA, 52]], C.red5, 1.8, '1.5 3.5');
    let ny = ncOut + 14;
    if (two) {
     term(880, ny, 'NC 2 in'); term(880, ny + 14, 'NC 2 out');
     path([[876, ny], [864, ny]], C.red5, 2); path([[876, ny + 14], [864, ny + 14]], C.red5, 1.8, '1.5 3.5');
     ny += 28;
    }
    term(880, ny, 'NO'); term(880, ny + 14, 'NO');
    path([[MX1, ny], [876, ny]], C.sig, 1.8); pinR(pinOf.central, ny);
    path([[876, ny + 14], [834, ny + 14]], C.gnd, 1.8); blues.push(ny + 14);
    by += h + 12;
   }
   if (parts.yellow) {
    box(880, by, 200, 58, 'YELLOW FLAG', 'latching · 1 NO', C.boxLine, 990);
    lamp(1060, by + 20, '#f5c542');
    term(880, by + 18, 'NO'); term(880, by + 34, 'NO');
    path([[MX1, by + 18], [876, by + 18]], C.sig, 1.8); pinR(pinOf.yellow, by + 18);
    path([[876, by + 34], [834, by + 34]], C.gnd, 1.8); blues.push(by + 34);
    by += 70;
   }
   gndRace = by + 2;
   path([[834, Math.min(...blues)], [834, gndRace], [MX1, gndRace]], C.gnd, 1.8); pinR('GND', gndRace);
   blues.forEach(b => dot(834, b, C.gnd));
   if (P.groups === 2 && parts.central) { text(990, by + 4, 'NC 2 (group 2): in from 5 V adapter 2,', {size: 8.5, color: C.red5, anchor: 'middle'}); text(990, by + 16, 'out to Relay A2’s VCC', {size: 8.5, color: C.red5, anchor: 'middle'}); by += 26; }
   if (parts.laneCalls) text(990, by + 16, 'LANE CALLS: AT EACH DRIVER STATION (LEFT)', {size: 8, color: C.muted, anchor: 'middle', spacing: 1});
   top.push(`<rect x="${RX0 + 14}" y="${ry}" width="${1096 - RX0 - 14}" height="${by + 26 - ry}" rx="10" fill="${C.raceBox}" stroke="${C.line}"/>`);
   ry = by + 40;
  } else ry = MTOP + 80;
  // 12 V adapter for the lights
  const V12 = 1262, N12 = 1272;
  let v12Low = 0, n12Low = 0;
  // a 4-channel MOSFET module (guide section B): S1–S4 from Mega pins, GND, POWER + / − from the 12 V adapter, the channels' − screws to the lamps
  const mosfet = (x, y, n, roles) => {
   box(x, y, 170, 116, '', '');
   text(x + 85, y + 17, `MOSFET MODULE${n ? ' ' + n : ''}`, {size: 13, color: C.text, anchor: 'middle', weight: 700, font: FONT, italic: true});
   text(x + 85, y + 112, '4 ch · IRF540 · 5–20 V', {size: 8, color: C.muted, anchor: 'middle'});
   const sy = [0, 1, 2, 3].map(i => y + 34 + i * 14), oy = [0, 1, 2, 3].map(i => y + 62 + i * 10), g = y + 92;
   roles.forEach((r, i) => {
    term(x, sy[i], `S${i + 1}${r ? '' : ' spare'}`);
    if (r) { path([[MX1, sy[i]], [x - 4, sy[i]]], C.sig, 1.6); pinR(pinOf[r], sy[i]); }
   });
   term(x, g, 'GND (every −)');
   term(x + 170, y + 30, 'POWER +', 'right'); term(x + 170, y + 44, 'POWER −', 'right');
   // POWER + / − go to two short buses beside the module, which meet the 12 V adapter's lines where no lamps are (power12)
   path([[x + 174, y + 30], [1038, y + 30]], C.v12, 2); dot(1038, y + 30, C.v12);
   path([[x + 174, y + 44], [1046, y + 44]], C.gnd, 2); dot(1046, y + 44, C.gnd);
   oy.forEach((o, i) => term(x + 170, o, `${i + 1} −${roles[i] ? '' : ' spare'}`, 'right'));
   return {g, oy, pp: y + 30, pm: y + 44};
  };
  const power12 = (mods, joinY) => {
   path([[1038, Math.min(joinY, ...mods.map(m => m.pp))], [1038, Math.max(joinY, ...mods.map(m => m.pp))]], C.v12, 2);
   path([[1046, Math.min(joinY + 5, ...mods.map(m => m.pm))], [1046, Math.max(joinY + 5, ...mods.map(m => m.pm))]], C.gnd, 2);
   path([[1038, joinY], [V12, joinY]], C.v12, 2); dot(V12, joinY, C.v12); v12Low = Math.max(v12Low, joinY);
   path([[1046, joinY + 5], [N12, joinY + 5]], C.gnd, 2); dot(N12, joinY + 5, C.gnd); n12Low = Math.max(n12Low, joinY + 5);
  };
  if (P.lights) {
   box(1110, MTOP + 76, 140, 50, '12 V ADAPTER', 'lights only · 2 A');
   term(1250, MTOP + 92, '+', 'right'); term(1250, MTOP + 108, '−', 'right');
   path([[1254, MTOP + 92], [V12, MTOP + 92]], C.v12, 2.4); path([[1254, MTOP + 108], [N12, MTOP + 108]], C.gnd, 2);
   ry = Math.max(ry, MTOP + 150);
  }
  if (parts.startLight && alt.mosfet) {
   const dy = ry + 8;
   caps(RX0 + 26, dy - 2, 'Start light bridge', C.head, 9);
   const m1 = mosfet(850, dy + 14, 1, ['greens', 'yellows', 'red:1', 'red:2']), m2 = mosfet(850, dy + 142, 2, ['red:3', 'red:4', 'red:5', null]);
   path([[MX1, m1.g], [846, m1.g]], C.gnd, 1.8); pinR('GND', m1.g);
   path([[836, m1.g], [836, m2.g], [846, m2.g]], C.gnd, 1.8); dot(836, m1.g, C.gnd);
   power12([m1, m2], dy + 134);
   const lx = 1060, lw = 214, lyTop = dy + 14;
   s.push(`<rect x="${lx}" y="${lyTop}" width="${lw}" height="78" rx="8" fill="${C.well}" stroke="${C.boxLine}"/>`);
   const cols = [0, 1, 2, 3, 4].map(i => lx + 26 + i * 41), r1 = lyTop + 26, r2 = lyTop + 54;
   path([[cols[0] - 12, lyTop + 10], [V12, lyTop + 10]], C.v12, 2); dot(V12, lyTop + 10, C.v12); v12Low = Math.max(v12Low, lyTop + 10);
   cols.forEach((cx, i) => {
    path([[cx - 12, lyTop + 10], [cx - 12, r2], [cx - 7, r2]], C.v12, 1.4); path([[cx - 12, r1], [cx - 7, r1]], C.v12, 1.4);
    lamp(cx, r1, i % 2 ? '#22c55e' : '#f5c542'); lamp(cx, r2, '#ef4444');
    text(cx, lyTop + 74, `R${i + 1}`, {size: 7.5, color: C.dim, anchor: 'middle'});
   });
   [[m1.oy[0], [1, 3], 0], [m1.oy[1], [0, 2, 4], 0], [m1.oy[2], [0], 1], [m1.oy[3], [1], 1], [m2.oy[0], [2], 1], [m2.oy[1], [3], 1], [m2.oy[2], [4], 1]].forEach(([oy, cs, row]) => {
    const tx = c => cols[c] + (row ? 4 : 11), far = Math.max(...cs.map(tx));
    path([[1024, oy], [far, oy]], C.lamp, 1.4);
    cs.forEach(c => { path([[tx(c), oy], [tx(c), row ? r2 + 7 : r1 + 2]], C.lamp, 1.4); dot(tx(c), oy, C.lamp); });
   });
   text(1020, dy + 272, 'every lamp + on +12 V · each channel switches its group’s −', {size: 8, color: C.muted, anchor: 'middle'});
   ry = dy + 284;
  } else if (parts.startLight) {
   const dy = ry + 8;
   caps(RX0 + 26, dy - 2, 'Start light bridge', C.head, 9);
   // GND line: the Mega's GND, the board's GND and the 12 V adapter's −
   path([[MX1, dy + 12], [N12, dy + 12]], C.gnd, 2); pinR('GND', dy + 12); n12Low = Math.max(n12Low, dy + 12);
   path([[V12, dy + 4], [1000, dy + 4], [1000, dy + 30]], C.v12, 2.4); v12Low = Math.max(v12Low, dy + 4);
   const bx = 850, by = dy + 30;
   box(bx, by, 170, 152, '', '');
   text(bx + 85, by + 26, 'DRIVER BOARD', {size: 16, color: C.text, anchor: 'middle', weight: 700, font: FONT, italic: true});
   text(bx + 85, by + 39, 'ULN2803A · 8 ch', {size: 9, color: C.muted, anchor: 'middle'});
   term(870, by, ''); text(870, by + 14, 'GND', {size: 8.5, color: C.termText, anchor: 'middle'});
   term(1000, by, ''); text(1000, by + 14, 'COM', {size: 8.5, color: C.termText, anchor: 'middle'});
   path([[870, dy + 12], [870, by - 4]], C.gnd, 2); dot(870, dy + 12, C.gnd);
   const ins = ['greens', 'yellows', 'red:1', 'red:2', 'red:3', 'red:4', 'red:5'];
   ins.forEach((r, i) => {
    const iy = by + 54 + i * 13;
    term(bx, iy, `IN${i + 1}`);
    path([[MX1, iy], [bx - 4, iy]], C.sig, 1.6); pinR(pinOf[r], iy);
   });
   // the bridge: row 1 yellow, green, yellow, green, yellow; row 2 five reds
   const lx = 1060, lw = 214, lyTop = dy + 30;
   s.push(`<rect x="${lx}" y="${lyTop}" width="${lw}" height="78" rx="8" fill="${C.well}" stroke="${C.boxLine}"/>`);
   const cols = [0, 1, 2, 3, 4].map(i => lx + 26 + i * 41), r1 = lyTop + 26, r2 = lyTop + 54;
   path([[cols[0] - 12, lyTop + 10], [V12, lyTop + 10]], C.v12, 2); v12Low = Math.max(v12Low, lyTop + 10);
   cols.forEach((cx, i) => {
    path([[cx - 12, lyTop + 10], [cx - 12, r2], [cx - 7, r2]], C.v12, 1.4); path([[cx - 12, r1], [cx - 7, r1]], C.v12, 1.4);
    lamp(cx, r1, i % 2 ? '#22c55e' : '#f5c542'); lamp(cx, r2, '#ef4444');
    text(cx, lyTop + 74, `R${i + 1}`, {size: 7.5, color: C.dim, anchor: 'middle'});
   });
   const outs = [[1, 3], [0, 2, 4], [0], [1], [2], [3], [4]];
   outs.forEach((cs, i) => {
    const oy = by + 92 + i * 9;
    term(bx + 170, oy, `OUT${i + 1}`, 'right');
    const row = i < 2 ? r1 : r2, tx = c => cols[c] + (i < 2 ? 11 : 4);
    const far = Math.max(...cs.map(tx));
    path([[bx + 174, oy], [far, oy]], C.lamp, 1.4);
    cs.forEach(c => { path([[tx(c), oy], [tx(c), row + (i < 2 ? 2 : 7)]], C.lamp, 1.4); dot(tx(c), oy, C.lamp); });
   });
   text(1166, by + 168, 'every lamp + on +12 V · the board switches each group’s −', {size: 8, color: C.muted, anchor: 'middle'});
   ry = by + 186;
  }
  if (parts.flags) {
   const fy = ry + 10;
   caps(RX0 + 26, fy - 2, 'Flag lights', C.head, 9);
   const rows = [{title: 'RED FLAG', role: 'flagred', my: fy + 14, color: '#ef4444', label: 'Red flag lights'}, {title: 'YELLOW FLAG', role: 'flagyellow', my: fy + 98, color: '#f5c542', label: 'Yellow flag lights'}];
   if (alt.mosfet) {
    const m = mosfet(850, fy + 34, parts.startLight ? 3 : 0, ['flagred', 'flagyellow', null, null]);
    path([[MX1, m.g], [846, m.g]], C.gnd, 1.8); pinR('GND', m.g);
    power12([m], fy + 86);
    rows[0].src = [1024, m.oy[0]]; rows[1].src = [1024, m.oy[1]];
   } else {
    const gy = fy + 78;
    path([[MX1, gy], [836, gy]], C.gnd, 1.8); pinR('GND', gy);
    path([[836, rows[0].my + 44], [836, rows[1].my + 44]], C.gnd, 1.8); dot(836, gy, C.gnd);
    rows.forEach(r => {
     const my = r.my;
     box(850, my, 150, 66, '', '', r.color);
     text(925, my + 32, r.title, {size: 14, color: C.text, anchor: 'middle', weight: 700, font: FONT, italic: true});
     text(925, my + 45, 'D4184 module', {size: 8.5, color: C.muted, anchor: 'middle'});
     term(850, my + 14, 'TRIG'); term(850, my + 44, 'GND');
     term(1000, my + 12, 'VIN+', 'right'); term(1000, my + 32, 'VIN−', 'right'); term(1000, my + 52, 'OUT−', 'right');
     path([[MX1, my + 14], [846, my + 14]], C.sig, 1.8); pinR(pinOf[r.role], my + 14);
     path([[836, my + 44], [846, my + 44]], C.gnd, 1.8); dot(836, my + 44, C.gnd);
     path([[1004, my + 12], [V12, my + 12]], C.v12, 2); dot(V12, my + 12, C.v12);
     path([[1004, my + 32], [N12, my + 32]], C.gnd, 2); dot(N12, my + 32, C.gnd); n12Low = Math.max(n12Low, my + 32);
     r.src = [1004, my + 52];
    });
   }
   // the flag cables: +12 V and that colour's −; every lamp taps them
   rows.forEach(r => {
    const my = r.my, lx0 = alt.mosfet ? 1060 : 1040, cy = my + 26, plus = my + 54, minus = my + 62;
    caps(lx0, my + 2, r.label + ' · up to 20', r.color === '#ef4444' ? C.redText : C.yelText, 8);
    path([[lx0, plus], [V12, plus]], C.v12, 2); dot(V12, plus, C.v12); v12Low = Math.max(v12Low, plus);
    path([r.src, [1034, r.src[1]], [1034, minus], [1250, minus]], C.lamp, 2);
    [1080, 1125, 1170, 1215].forEach(x => {
     lamp(x, cy, r.color);
     path([[x - 4, cy + 7], [x - 4, plus]], C.v12, 1.4); dot(x - 4, plus, C.v12);
     path([[x + 4, cy + 7], [x + 4, minus]], C.lamp, 1.4); dot(x + 4, minus, C.lamp);
    });
   });
   ry = fy + 182;
  }
  if (P.lights) {
   path([[V12, MTOP + 92], [V12, v12Low]], C.v12, 2.4);
   path([[N12, MTOP + 108], [N12, n12Low]], C.gnd, 2);
  }
  const rightBottom = Math.max(ry, MTOP + 150);

  // ── The Mega ──
  const bottom = Math.max(leftBottom, rightBottom + 10, MTOP + 360);
  top.push(`<rect x="${RX0 - 10}" y="62" width="${RX1 - RX0 + 10}" height="${bottom - 62}" rx="12" fill="${C.panel}" stroke="${C.line}"/>`);
  top.push(`<text x="${RX0 + 10}" y="${62 + 22}" font-family="${SANS}" font-size="10" fill="${C.head}" font-weight="700" letter-spacing="1.6">RACE CONTROL &amp; EXTRAS</text>`);
  const megaH = bottom - MTOP - 6;
  s.push(`<rect x="${MX0}" y="${MTOP}" width="${MX1 - MX0}" height="${megaH}" rx="6" fill="${C.mega}" stroke="${C.megaLine}" stroke-width="2"/>`);
  [[MX0 + 8, MTOP + 8], [MX1 - 8, MTOP + 8], [MX0 + 8, MTOP + megaH - 8], [MX1 - 8, MTOP + megaH - 8]].forEach(([x, y]) => s.push(`<circle cx="${x}" cy="${y}" r="3" fill="none" stroke="#d4a017"/>`));
  const mc = (MX0 + MX1) / 2;
  s.push(`<text x="${mc}" y="${MTOP + 20}" font-family="${SANS}" font-size="8.5" fill="${C.megaSub}" text-anchor="middle" letter-spacing="3">ARDUINO</text>`);
  s.push(`<text x="${mc}" y="${MTOP + 42}" font-family="${FONT}" font-size="21" font-weight="700" font-style="italic" fill="#fff" text-anchor="middle">MEGA 2560</text>`);
  pinsL.forEach(({pin, y}) => { s.push(`<rect x="${MX0 - 4}" y="${y - 4}" width="8" height="8" rx="1" fill="${C.pin}"/>`); text(MX0 + 8, y + 4, pin, {size: 11, color: '#fff', weight: 700}); });
  pinsR.forEach(({pin, y}) => { s.push(`<rect x="${MX1 - 4}" y="${y - 4}" width="8" height="8" rx="1" fill="${C.pin}"/>`); text(MX1 - 8, y + 4, pin, {size: 11, color: '#fff', weight: 700, anchor: 'end'}); });

  // legend
  const legend = [['5 V', C.red5, ''], ['GND', C.gnd, ''], ['signal', C.sig, ''], ['lane call', C.sig, '5 3.5'], ['relay control', C.relay, '6 4'], ['hard cut (NC)', C.red5, '1.5 3.5'], ['track + (lab supply)', C.track, ''], ['controller → rail A', C.ctrl, ''], ['track −', C.neg, ''], ['reduced + (via buck)', C.track, '6 4'], ['+12 V (lights)', C.v12, ''], ['switched lamp −', C.lamp, '']];
  let lx = 24;
  const leg = legend.map(([t, c, d]) => {
   const w = 28 + t.length * 5, x = lx;
   lx += w + 10;
   return `<path d="M${x} 20h20" stroke="${c}" stroke-width="${c === C.track && !d ? 5 : 2.4}"${d ? ` stroke-dasharray="${d}"` : ''}/><text x="${x + 25}" y="23.5" font-family="${SANS}" font-size="9" fill="${C.muted}">${esc(t)}</text>`;
  }).join('') + `<circle cx="${lx + 4}" cy="20" r="3.2" fill="${C.muted}"/><text x="${lx + 12}" y="23.5" font-family="${SANS}" font-size="9" fill="${C.muted}">= joined</text>`;
  const H = bottom + 24;
  return {svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc('Wiring diagram: ' + layoutName(lanes, parts))}"><rect width="${W}" height="${H}" fill="${C.bg}"/>${leg}${top.join('')}${s.join('')}</svg>`, width: W, height: H, pins: pinsL.length + pinsR.length};
 }

 const api = {MAX_LANES, PART_KEYS, variantOf, problemsOf, layout, layoutName, guideStep, roleLabel, plan, shoppingList, draw};
 root.MegaWiring = api;
 if (typeof module !== 'undefined') module.exports = api;

 // ── The page ───────────────────────────────────────────────────────────────
 if (typeof document === 'undefined') return;
 const $ = s => document.querySelector(s);
 const app = $('#mega-wiring');
 if (!app) return;
 const ALT_KEYS = ['mosfet', 'dial', 'slot'];
 const state = {lanes: 2, parts: {sectors: false, laneCalls: true, central: true, yellow: true, startLight: false, flags: false}, alt: {mosfet: false, dial: false, slot: false}};
 // the choice lives in the address, so a link opens the same diagram: #lanes=4&parts=central,yellow
 function readHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  const n = Number(q.get('lanes'));
  if (n >= 1 && n <= MAX_LANES) state.lanes = n;
  if (q.has('parts')) {
   const on = new Set(q.get('parts').split(',').filter(Boolean));
   PART_KEYS.forEach(k => { state.parts[k] = on.has(k); });
  }
  const alt = new Set((q.get('alt') || '').split(',').filter(Boolean));
  ALT_KEYS.forEach(k => { state.alt[k] = alt.has(k); });
 }
 function writeHash() {
  const on = PART_KEYS.filter(k => state.parts[k]).join(',');
  const alt = ALT_KEYS.filter(k => state.alt[k]).join(',');
  history.replaceState(null, '', `#lanes=${state.lanes}&parts=${on}${alt ? '&alt=' + alt : ''}`);
 }
 const fmtPins = lay => Object.keys(lay).length;
 const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
 const altOn = () => ({mosfet: state.alt.mosfet && !!(state.parts.startLight || state.parts.flags), dial: state.alt.dial && !!state.parts.yellow, slot: state.alt.slot});
 const drawDiagram = () => { $('#mw-diagram').innerHTML = draw(state.lanes, state.parts, theme(), altOn()).svg; };
 function render() {
  const {lanes, parts} = state;
  if (lanes > 8) parts.sectors = false;
  app.querySelectorAll('[data-lanes]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.lanes) === lanes)));
  app.querySelectorAll('[data-part]').forEach(i => {
   i.checked = !!parts[i.dataset.part];
   if (i.dataset.part === 'sectors') {
    i.disabled = lanes > 8;
    i.closest('label').classList.toggle('is-disabled', lanes > 8);
   }
  });
  $('#mw-sector-note').hidden = lanes <= 8;
  app.querySelectorAll('[data-alt]').forEach(i => {
   const k = i.dataset.alt, off = (k === 'mosfet' && !(parts.startLight || parts.flags)) || (k === 'dial' && !parts.yellow);
   i.checked = !!state.alt[k]; i.disabled = off;
   i.closest('label').classList.toggle('is-disabled', off);
  });
  const lay = layout(lanes, parts), P = plan(lanes, parts), step = guideStep(lanes, parts);
  $('#mw-name').textContent = layoutName(lanes, parts);
  $('#mw-step').textContent = step ? `This is step ${step} in the Slotcar Timing Setup Guide.` : 'Not drawn in the Slotcar Timing Setup Guide: its pins follow the guide’s rules.';
  const facts = [`${fmtPins(lay)} Mega pins + USB`, `${P.pairs} IR ${P.pairs === 1 ? 'pair' : 'pairs'}`];
  if (P.groups === 2) facts.push('2 track groups');
  $('#mw-facts').innerHTML = facts.map(f => `<li>${esc(f)}</li>`).join('');
  const power = $('#mw-power');
  if (P.adapters === 2) power.innerHTML = '<strong>Two 5 V adapters.</strong> More than eight lanes need more than USB can give, so the track splits into two groups: each has its own 5 V adapter, lab supply, relays and buck converter. The Mega stays on USB for data.';
  else if (P.adapters === 1) power.innerHTML = `<strong>Add a 5 V adapter.</strong> The sensors${P.relays ? ' and relay coils' : ''} need about ${P.usb - 80} mA: more than the Mega’s USB port can give. The adapter powers them; the Mega stays on USB for data.`;
  else if (P.usb > 400) power.innerHTML = `<strong>USB, but close.</strong> About ${P.usb} mA from the PC’s USB port, near its 500 mA. Measure it with a USB power meter; if the Mega resets, add a 5 V adapter.`;
  else power.innerHTML = `<strong>USB is enough.</strong> About ${P.usb} mA from the PC’s USB port, well inside its 500 mA.`;
  drawDiagram();
  $('#mw-pins').innerHTML = Object.entries(lay).sort(([a], [b]) => sortPin(a) - sortPin(b)).map(([pin, p]) => `<tr><th scope="row" class="mono">${pin}</th><td>${esc(roleLabel(p))}</td></tr>`).join('');
  $('#mw-parts').innerHTML = shoppingList(lanes, parts, altOn()).map(r => `<tr><td class="mono">${esc(r.qty)}</td><td><strong>${esc(r.what)}</strong>${r.note ? `<small>${esc(r.note)}</small>` : ''}</td></tr>`).join('');
  $('#mw-app-name').textContent = layoutName(lanes, parts);
  writeHash();
 }
 const sortPin = p => (p[0] === 'A' ? 100 : 0) + Number(p.slice(1));
 app.addEventListener('click', e => {
  const b = e.target.closest('[data-lanes]');
  if (b) { state.lanes = Number(b.dataset.lanes); render(); }
 });
 app.addEventListener('change', e => {
  const i = e.target.closest('[data-part]');
  if (i) { state.parts[i.dataset.part] = i.checked; render(); }
  const a = e.target.closest('[data-alt]');
  if (a) { state.alt[a.dataset.alt] = a.checked; render(); }
 });
 const zoom = $('#mw-zoom');
 zoom.addEventListener('click', () => {
  const on = zoom.getAttribute('aria-pressed') !== 'true';
  zoom.setAttribute('aria-pressed', String(on));
  zoom.textContent = on ? 'Fit to width' : 'Zoom to 100%';
  $('#mw-frame').classList.toggle('is-zoomed', on);
 });
 $('#mw-download').addEventListener('click', () => {
  const blob = new Blob([draw(state.lanes, state.parts, theme(), altOn()).svg], {type: 'image/svg+xml'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `SlotForge Mega wiring - ${layoutName(state.lanes, state.parts)}.svg`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
 });
 $('#mw-open').addEventListener('click', () => {
  const blob = new Blob([draw(state.lanes, state.parts, theme(), altOn()).svg], {type: 'image/svg+xml'});
  window.open(URL.createObjectURL(blob), '_blank', 'noopener');
 });
 window.addEventListener('hashchange', () => { readHash(); render(); });
 // the diagram follows the site's light and dark theme
 new MutationObserver(drawDiagram).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
 readHash();
 render();
})(typeof window !== 'undefined' ? window : globalThis);
