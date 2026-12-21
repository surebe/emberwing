// EMBERWING — Scoop the Sea, Rain on the Fire, Green the Islands Again.
// A water-bomber flight game: skim the sea to fill the belly tank, climb,
// and drop a visible rain curtain on burning zones. Every zone you douse
// turns from flame and smoke to green, island by island, until the whole
// archipelago is green again. 12 islands, 96 named fire zones, 24 aircraft,
// 60 rescue missions, 36 landmarks, 8 weather patterns, 120 rescue stamps,
// 36 in-flight faults with 3-way decision cards, 12 island runways, and
// 11,520 sorties (60 missions x 24 aircraft x 8 weathers). Tank weight is
// real physics: a full belly tank raises stall speed, kills climb and
// widens turns. Rain lands where dropSolution says (fall time, forward
// throw, wind drift) — release early, watch the DROP reticle. Land low
// and slow on a runway to refuel and repair every fault.
import { ISLANDS, ZONES, AIRCRAFT, MISSIONS, LANDMARKS, WEATHER, STAMPS, MODES, COUNTS, FAULTS, SORTIES } from "./data.js";
import { initAudio, setEngine, setRain, chime } from "./audio.js";
import { dropSolution, releasePointFor, targetRingRadiusM } from "./targeting.js";
import { RUNWAYS, runwayCorners, nearestRunway, landingCheck } from "./runways.js";
import { flightPhysics, stallMarginKt, isNearStall } from "./physics.js";

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W; canvas.height = H;
const statusEl = document.getElementById("status");
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot") || "";

// Deterministic decoration RNG so screenshots and replays are stable.
let seed = 20261220;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
const TREES = [], WAVES = [], CLOUDS = [], STARS = [];
for (let i = 0; i < 900; i++) { const isl = ISLANDS[i % 12]; const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.92; TREES.push({ x: isl.x + Math.cos(a) * isl.rx * r, y: isl.y + Math.sin(a) * isl.ry * r, s: 0.6 + rnd() }); }
for (let i = 0; i < 260; i++) WAVES.push({ x: (rnd() - 0.5) * 7200, y: (rnd() - 0.5) * 6400, s: 0.5 + rnd() });
for (let i = 0; i < 22; i++) CLOUDS.push({ x: rnd() * 1400 - 60, y: 26 + rnd() * 190, s: 0.5 + rnd() * 1.5, v: 2 + rnd() * 6 });
for (let i = 0; i < 130; i++) STARS.push({ x: rnd() * W, y: rnd() * 280, s: rnd() * 1.8 + 0.4 });

const S = {
  screen: "title", mode: 0, mission: 0, planeIdx: 0, weather: 0,
  x: 0, y: 1150, heading: -Math.PI / 2, alt: 80, speed: 150, throttle: 0.65, bank: 0,
  tank: 0, scooping: false, dropping: false, cockpit: false, paused: false,
  doused: new Set(), zoneWet: new Map(), score: 0, time: 0, timeLeft: 420,
  village: 100, message: "", messageT: 0, popup: "", popupT: 0, t: 0,
  autopilot: false, won: false, lost: false, drops: 0, scoops: 0, selectedStamp: 0,
  mouseX: W / 2, mouseY: H / 2, mouseDown: false, keys: {}, buttons: [],
  rain: [], spray: [], smoke: [], sparks: [],
  mods: null, fault: null, faultAt: 22, faultsSeen: 0, decisions: 0,
  fuelKg: 0, sortie: 1, lastDecision: "", creepMul: 1, leak: 0,
  landings: 0, landedKey: null, stallWarn: false,
};
function freshMods() {
  return { scoop: 1, drop: 1, turn: 1, speed: 1, climb: 1, score: 1, drain: 1,
    stall: 0, speedCap: 0, tankCap: 0, pitot: 0, tankLie: 0, gps: 0, fuel: 1 };
}
S.mods = freshMods();
// Live flight physics: gross weight drives stall, climb and turn.
function phys() { return flightPhysics(plane(), S.tank, S.mods); }
function raiseFault(idx) {
  const f = FAULTS[idx % FAULTS.length];
  S.fault = f; S.faultsSeen++;
  say(`FAULT ${f.id}/36: ${f.name} — ${f.effect}. Press 7, 8 or 9.`);
}
function decide(n) {
  if (!S.fault) return;
  const c = S.fault.choices[n]; if (!c) return;
  const m = c.mods, p = plane();
  for (const k of ["scoop", "drop", "turn", "speed", "climb", "score", "drain", "fuel"])
    if (m[k]) S.mods[k] *= m[k];
  for (const k of ["stall", "speedCap", "tankCap", "pitot", "tankLie", "gps"])
    if (m[k]) S.mods[k] += m[k];
  if (m.tank) S.tank = Math.max(0, Math.min(p.tank, S.tank + m.tank));
  if (m.tankFrac) S.tank *= m.tankFrac;
  if (m.time && S.timeLeft !== Infinity) S.timeLeft = Math.max(5, S.timeLeft + m.time);
  if (m.village) S.village = Math.max(0, Math.min(100, S.village + m.village));
  if (m.scoreAdd) S.score += m.scoreAdd;
  if (m.creep) S.creepMul *= m.creep;
  if (m.leak) S.leak += m.leak;
  S.decisions++;
  S.lastDecision = `${S.fault.name} → ${c.label} (${c.note})`;
  say(S.lastDecision, `DECISION ${S.decisions}: ${c.note.toUpperCase()}`);
  S.fault = null; S.faultAt = S.time + 52;
}
function plane() { return AIRCRAFT[S.planeIdx]; }
function weather() { return WEATHER[S.weather]; }
function say(msg, popup) { S.message = msg; S.messageT = 4; if (popup) { S.popup = popup; S.popupT = 3.2; } statusEl.textContent = msg; }

function resetRun(modeIdx, missionIdx) {
  S.mode = modeIdx; if (missionIdx != null) S.mission = missionIdx;
  const m = MODES[S.mode];
  S.weather = S.mode === 1 ? 2 : (MISSIONS[S.mission] ? MISSIONS[S.mission].weather : 0);
  S.x = 0; S.y = 1500; S.heading = -Math.PI / 2; S.alt = 42; S.speed = 155; S.throttle = 0.65; S.bank = 0;
  S.tank = 0; S.scooping = false; S.dropping = false; S.cockpit = false; S.paused = false;
  S.doused = new Set(); S.zoneWet = new Map(); S.score = 0; S.time = 0;
  S.timeLeft = m.minutes ? m.minutes * 60 : Infinity; S.village = 100;
  S.won = false; S.lost = false; S.drops = 0; S.scoops = 0; S.rain = []; S.spray = [];
  S.mods = freshMods(); S.fault = null; S.faultAt = 22; S.faultsSeen = 0; S.decisions = 0;
  S.creepMul = 1; S.leak = 0; S.lastDecision = ""; S.landings = 0; S.landedKey = null; S.stallWarn = false;
  S.fuelKg = plane().fuelKg;
  S.sortie = (S.mission * 24 + S.planeIdx) * 8 + S.weather + 1;
  S.screen = "flight";
  say(`${m.name}: douse ${m.target} zones. Skim the sea low to scoop, then rain on the fire.`);
}
function overIsland(x, y) {
  for (const isl of ISLANDS) { const dx = (x - isl.x) / isl.rx, dy = (y - isl.y) / isl.ry; if (dx * dx + dy * dy < 1) return isl; }
  return null;
}
function nearestBurning() {
  let best = null, bd = 1e18;
  for (const z of ZONES) if (!S.doused.has(z.id)) { const d = (z.x - S.x) ** 2 + (z.y - S.y) ** 2; if (d < bd) { bd = d; best = z; } }
  return best;
}
function islandGreen(i) { return ZONES.filter((z) => z.island === i).every((z) => S.doused.has(z.id)); }
function stampsEarned() {
  let n = S.doused.size;
  for (let i = 0; i < 12; i++) if (islandGreen(i)) n += 2;
  return Math.min(120, n);
}

// ---- simulation ------------------------------------------------------------
function update(dt) {
  S.t += dt;
  for (const c of CLOUDS) { c.x += c.v * dt; if (c.x > W + 160) c.x = -160; }
  if (S.screen !== "flight" || S.paused || S.won || S.lost) { updateParticles(dt); return; }
  S.time += dt;
  if (S.timeLeft !== Infinity) S.timeLeft -= dt;
  const p = plane(), k = S.keys;
  let turn = 0, climb = 0;
  if (k.ArrowLeft || k.a) turn -= 1;
  if (k.ArrowRight || k.d) turn += 1;
  if (k.ArrowUp || k.w) climb += 1;
  if (k.ArrowDown || k.s) climb -= 1;
  if (S.mouseDown && !S.autopilot) {
    turn += Math.max(-1, Math.min(1, (S.mouseX - W / 2) / 260));
    climb += Math.max(-1, Math.min(1, (H / 2 - S.mouseY) / 220));
  }
  if (k["+"] || k["="]) S.throttle = Math.min(1, S.throttle + dt * 0.5);
  if (k["-"] || k["_"]) S.throttle = Math.max(0.15, S.throttle - dt * 0.5);
  if (S.autopilot) autopilot(dt, (t, c) => { turn = t; climb = c; });
  const ph = phys();
  S.heading += turn * (ph.turnDeg * Math.PI / 180) * dt * (S.speed / 150);
  S.bank += ((turn * 0.85) - S.bank) * Math.min(1, dt * 5);
  const stall = S.speed < ph.stallKt;
  S.stallWarn = isNearStall(S.speed, ph.stallKt);
  S.climbRate = climb * ph.climbMs * 3.4 - (stall ? 30 : 0);
  S.alt += S.climbRate * dt;
  S.alt = Math.max(4, Math.min(320, S.alt));
  const tankDrag = (S.tank / p.tank) * 34;
  let targetSpeed = Math.min(70 + S.throttle * 190 - Math.max(0, climb) * 22 - tankDrag - (S.scooping ? 26 : 0),
    300 + S.mods.speedCap) * S.mods.speed;
  if (S.fuelKg <= 0) targetSpeed = Math.min(targetSpeed, 98); // flameout: glide to a runway
  S.fuelKg = Math.max(0, S.fuelKg - dt * (6 + S.throttle * 14) * S.mods.fuel);
  if (S.leak) S.tank = Math.max(0, S.tank - S.leak * dt / 60);
  if (!S.fault && S.time >= S.faultAt && S.mode !== 2) raiseFault((S.faultsSeen * 7 + S.mission * 3 + S.planeIdx) % 36);
  S.speed += (targetSpeed - S.speed) * Math.min(1, dt * 0.8);
  const wind = weather().wind;
  S.x += (Math.cos(S.heading) * S.speed + wind * 0.55) * dt;
  S.y += (Math.sin(S.heading) * S.speed + wind * 0.18) * dt;
  S.x = Math.max(-4400, Math.min(4400, S.x)); S.y = Math.max(-4200, Math.min(3600, S.y));

  const isl = overIsland(S.x, S.y);
  const wantScoop = !!(k.Shift || k.f || S.autoScoop);
  S.scooping = wantScoop && !isl && S.alt < 26 && S.tank < p.tank + S.mods.tankCap;
  if (S.scooping) {
    const before = S.tank;
    S.tank = Math.min(p.tank + S.mods.tankCap, S.tank + p.scoop * S.mods.scoop * dt * 2.2);
    if (before === 0) S.scoops++;
    for (let i = 0; i < 3; i++) S.spray.push({ x: planeScreen().cx + (rnd() - 0.5) * 120, y: 612 + rnd() * 16, vx: (rnd() - 0.5) * 90, vy: -60 - rnd() * 110, life: 0.7 });
    if (S.tank >= p.tank && before < p.tank) say("Tank full — climb and rain on the fire! [Space]", `TANK FULL ${p.tank} t`);
  } else if (wantScoop && isl) say("Scoop over open sea, not land — find blue water and fly low.");
  else if (wantScoop && S.alt >= 26) say("Too high to scoop — descend below 26 m over the sea.");

  const wantDrop = !!(k[" "] || k.x || S.autoDrop);
  S.dropping = wantDrop && S.tank > 0 && S.alt > 30;
  if (wantDrop && S.tank <= 0) say("Tank empty — skim the sea low and hold Shift to scoop.");
  if (S.dropping) {
    if (!S.wasDropping) S.drops++;
    S.tank = Math.max(0, S.tank - dt * 16 * S.mods.drain);
    const driftX = wind * 2.4, ps = planeScreen();
    for (let i = 0; i < 7; i++) S.rain.push({ x: ps.cx + (rnd() - 0.5) * p.dropWidth * 1.15, y: ps.cy + 46, vy: 330 + rnd() * 160, vx: driftX + (rnd() - 0.5) * 26, life: 1.1 });
    const sol = dropSolution(S, wind), gx = sol.x, gy = sol.y; // rain lands ahead: throw + drift
    for (const rwy of RUNWAYS) { // runway strips on the chart
    const a = mapXY(rwy.cx - rwy.lengthM / 2, rwy.cy), b = mapXY(rwy.cx + rwy.lengthM / 2, rwy.cy);
    ctx.strokeStyle = "#f5f7fa"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = "#58d977"; ctx.beginPath(); ctx.arc(a.x, a.y, 3.4, 0, 6.283); ctx.fill();
  }
  for (const z of ZONES) {
      if (S.doused.has(z.id)) continue;
      const d = Math.hypot(z.x - gx, z.y - gy);
      if (d < targetRingRadiusM(p.dropWidth)) {
        const wet = (S.zoneWet.get(z.id) || 0) + dt * (1.7 - d / (p.dropWidth + 90)) * S.mods.drop;
        S.zoneWet.set(z.id, wet);
        if (wet > 0.55 + z.intensity * 0.16) douseZone(z);
      }
    }
  }
  S.wasDropping = S.dropping;
  setRain(S.dropping); setEngine(S.throttle, true);

  // Runway landing: low + slow + aligned over a strip = refuel + repair.
  const land = landingCheck(S);
  if (land.canLand && S.landedKey !== land.runway.id) {
    S.landedKey = land.runway.id; S.landings++;
    S.fuelKg = p.fuelKg; S.mods = freshMods(); S.leak = 0; S.score += 250;
    say(`Landed ${land.runway.name}: fuel full ${p.fuelKg} kg, all faults repaired.`, `LANDED ${land.runway.name} ✓ FUEL+REPAIR`);
    chime(true);
  } else if (!land.overStrip) S.landedKey = null;
  else if (land.tooFast && S.messageT <= 0) say(`Too fast to land on ${land.runway.name} — slow below 150 kt, under 32 m.`);
  else if (S.fuelKg <= 0 && S.messageT <= 0) say(`Fuel empty — glide to ${land.runway.name}, ${land.distM} m: land low and slow to refuel.`);
  // Fire creeps toward villages while zones burn.
  const burning = 96 - S.doused.size;
  if (S.mode !== 2) S.village -= dt * burning * 0.0016 * S.creepMul;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.popupT > 0) S.popupT -= dt;
  updateParticles(dt);
  const target = MODES[S.mode].target;
  if (S.doused.size >= target) { S.won = true; S.screen = "win"; chime(true); say(`Archipelago saved: ${S.doused.size} zones green.`); }
  else if (S.village <= 0 || S.timeLeft <= 0) { S.lost = true; S.screen = "loss"; chime(false); say("The fire reached the village."); }
}
function douseZone(z) {
  S.doused.add(z.id); S.zoneWet.delete(z.id);
  S.score += Math.round((100 * z.intensity + Math.round(S.tank)) * S.mods.score);
  chime(true);
  const isl = ISLANDS[z.island];
  if (islandGreen(z.island)) say(`${isl.name} is fully green — ${isl.village} is safe!`, `${isl.name.toUpperCase()} GREEN ✓`);
  else say(`Zone ${z.id} doused: ${z.name} turns green.`, `ZONE ${S.doused.size}/96 DOUSED ✓`);
}
function updateParticles(dt) {
  for (const arr of [S.rain, S.spray, S.smoke, S.sparks]) {
    for (let i = arr.length - 1; i >= 0; i--) {
      const q = arr[i]; q.life -= dt; q.x += (q.vx || 0) * dt; q.y += (q.vy || 0) * dt;
      if (arr === S.spray) q.vy += 420 * dt;
      if (q.life <= 0) arr.splice(i, 1);
    }
  }
}
// Bot pilot: proves the full scoop -> climb -> drop -> douse loop.
function autopilot(dt, set) {
  const p = plane();
  let tx, ty, tAlt;
  S.autoScoop = false; S.autoDrop = false;
  if (S.tank < p.tank * 0.92 && !S.botDropping) { tx = 0; ty = 1120; tAlt = 13; S.autoScoop = !overIsland(S.x, S.y) && S.alt < 26; }
  else {
    S.botDropping = true;
    const z = nearestBurning(); if (!z) { set(0, 0); return; }
    const rel = releasePointFor(z, S, weather().wind);
    tx = rel.x; ty = rel.y; tAlt = 82;
    const sol = dropSolution(S, weather().wind);
    if (Math.hypot(z.x - sol.x, z.y - sol.y) < targetRingRadiusM(p.dropWidth) && S.tank > 0) S.autoDrop = true;
    if (S.tank <= 1) S.botDropping = false;
  }
  let dh = Math.atan2(ty - S.y, tx - S.x) - S.heading;
  while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
  S.throttle = 0.82;
  set(Math.max(-1, Math.min(1, dh * 1.7)), Math.max(-1, Math.min(1, (tAlt - S.alt) / 34)));
}

// ---- drawing helpers -------------------------------------------------------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function panel(x, y, w, h, fill) { rr(x, y, w, h, 12); ctx.fillStyle = fill || "rgba(8,28,42,0.72)"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1.5; ctx.stroke(); }
function text(s, x, y, size, color, align, weight) {
  ctx.font = `${weight || 700} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = color || "#fff"; ctx.fillText(s, x, y);
}
function shadowText(s, x, y, size, color, align, weight) {
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  text(s, x, y, size, color, align, weight); ctx.restore();
}
// Perspective projection: camera behind/above the plane, heading = forward.
function project(x, y) {
  const dx = x - S.x, dy = y - S.y;
  const fx = Math.cos(S.heading), fy = Math.sin(S.heading);
  const fwd = dx * fx + dy * fy, side = -dx * fy + dy * fx;
  if (fwd < -260) return null;
  const sc = 880 / (fwd + 880);
  return { x: W / 2 + side * sc * 0.92, y: 292 + 300 * sc + (S.alt - 80) * 0.22 * sc, sc, fwd };
}
function drawSky(dusk) {
  const g = ctx.createLinearGradient(0, 0, 0, 330);
  if (dusk) { g.addColorStop(0, "#1c2a55"); g.addColorStop(0.55, "#7a4468"); g.addColorStop(1, "#f2995c"); }
  else { g.addColorStop(0, "#7ec8ee"); g.addColorStop(0.6, "#bfe6f5"); g.addColorStop(1, "#ffe3b3"); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 330);
  if (dusk) { ctx.fillStyle = "#fff"; for (const st of STARS) { ctx.globalAlpha = 0.35 + st.s * 0.3; ctx.fillRect(st.x, st.y, st.s, st.s); } ctx.globalAlpha = 1; }
  // sun + glow
  const sx = dusk ? 1010 : 1085, sy = dusk ? 238 : 92;
  const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
  sg.addColorStop(0, "rgba(255,236,170,0.95)"); sg.addColorStop(0.25, "rgba(255,205,110,0.55)"); sg.addColorStop(1, "rgba(255,205,110,0)");
  ctx.fillStyle = sg; ctx.fillRect(sx - 160, sy - 160, 320, 320);
  ctx.fillStyle = "#fff2c4"; ctx.beginPath(); ctx.arc(sx, sy, dusk ? 34 : 27, 0, 6.283); ctx.fill();
  for (const c of CLOUDS) {
    ctx.fillStyle = dusk ? "rgba(70,50,90,0.38)" : "rgba(255,255,255,0.62)";
    for (const [ox, oy, r] of [[0, 0, 34], [38, 6, 26], [-40, 8, 24], [12, -14, 24]]) {
      ctx.beginPath(); ctx.ellipse(c.x + ox * c.s, c.y + oy * c.s, r * c.s, r * 0.42 * c.s, 0, 0, 6.283); ctx.fill();
    }
  }
  // distant island silhouettes on the horizon
  ctx.fillStyle = dusk ? "rgba(45,40,80,0.75)" : "rgba(90,130,140,0.5)";
  for (const [hx, hw, hh] of [[90, 300, 42], [430, 210, 30], [760, 340, 52], [1140, 260, 36]]) {
    ctx.beginPath(); ctx.moveTo(hx - hw / 2, 300); ctx.quadraticCurveTo(hx, 300 - hh * 2, hx + hw / 2, 300); ctx.closePath(); ctx.fill();
  }
}
function drawSea(dusk) {
  const g = ctx.createLinearGradient(0, 292, 0, H);
  if (dusk) { g.addColorStop(0, "#35507a"); g.addColorStop(0.4, "#1d3d63"); g.addColorStop(1, "#102a47"); }
  else { g.addColorStop(0, "#3d9db8"); g.addColorStop(0.45, "#1f7fa3"); g.addColorStop(1, "#0f5d84"); }
  ctx.fillStyle = g; ctx.fillRect(0, 292, W, H - 292);
  // sun glitter lane + perspective wave flecks
  ctx.fillStyle = dusk ? "rgba(255,220,150,0.07)" : "rgba(255,220,150,0.20)";
  ctx.beginPath(); ctx.moveTo(1040, 296); ctx.lineTo(1130, 296); ctx.lineTo(1210, H); ctx.lineTo(960, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2; ctx.lineCap = "round";
  for (const wv of WAVES) {
    const q = project(wv.x, wv.y); if (!q || q.fwd < -60 || q.fwd > 3400) continue;
    if (overIsland(wv.x, wv.y)) continue;
    const len = 26 * q.sc * wv.s;
    ctx.globalAlpha = Math.min(0.75, q.sc + 0.12);
    ctx.beginPath(); ctx.moveTo(q.x - len / 2, q.y); ctx.quadraticCurveTo(q.x, q.y - 3 * q.sc, q.x + len / 2, q.y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // scoop lane buoys south of Amber Farm Valley
  for (let i = 0; i < 7; i++) {
    const q = project(-420 + i * 140, 1120); if (!q) continue;
    ctx.fillStyle = i % 2 ? "#ffd166" : "#e8542f";
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(2, 7 * q.sc), 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fillRect(q.x - 1, q.y - 12 * q.sc, 2, 8 * q.sc);
  }
}
function islandPath(isl, shrink) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const wob = 1 + 0.07 * Math.sin(a * 3 + isl.x * 0.01) + 0.05 * Math.cos(a * 5 + isl.y * 0.01);
    const q = project(isl.x + Math.cos(a) * isl.rx * shrink * wob, isl.y + Math.sin(a) * isl.ry * shrink * wob);
    if (!q) { started = false; continue; }
    if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
  }
  ctx.closePath(); return started;
}
function drawIslands(dusk) {
  const sorted = [...ISLANDS].map((isl, i) => ({ isl, i, d: Math.hypot(isl.x - S.x, isl.y - S.y) })).sort((a, b) => b.d - a.d);
  for (const { isl, i } of sorted) {
    const c = project(isl.x, isl.y); if (!c || c.fwd > 4200) continue;
    // beach ring then terrain then inner highland
    if (islandPath(isl, 1.06)) { ctx.fillStyle = dusk ? "#8a7355" : "#ecd29a"; ctx.fill(); }
    if (islandPath(isl, 1.0)) {
      const g = ctx.createLinearGradient(0, c.y - 160 * c.sc, 0, c.y + 190 * c.sc);
      g.addColorStop(0, isl.top); g.addColorStop(1, isl.hue);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "rgba(60,40,20,0.35)"; ctx.lineWidth = 2; ctx.stroke();
    }
    if (islandPath(isl, 0.62)) { ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fill(); }
    drawIslandFeature(isl, c, dusk);
    // runway strip (runways.js): asphalt, centreline, threshold + edge
    // lights, painted 09 / 27 numbers — land low+slow here to refuel.
    const rwy = RUNWAYS[i], corners = runwayCorners(rwy).map((q) => project(q.x, q.y));
    if (corners.every(Boolean) && c.sc > 0.14) {
      ctx.fillStyle = "#3d434c"; ctx.beginPath();
      corners.forEach((q, ci) => ci ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#f5f7fa"; ctx.lineWidth = Math.max(1.5, 3 * c.sc); ctx.stroke();
      const midL = project(rwy.cx - rwy.lengthM / 2, rwy.cy), midR = project(rwy.cx + rwy.lengthM / 2, rwy.cy);
      ctx.strokeStyle = "#ffffff"; ctx.setLineDash([10, 8]); ctx.lineWidth = Math.max(2, 4 * c.sc);
      ctx.beginPath(); ctx.moveTo(midL.x, midL.y); ctx.lineTo(midR.x, midR.y); ctx.stroke(); ctx.setLineDash([]);
      for (let li = 0; li <= 8; li++) { // edge lights both sides
        const lx = rwy.cx - rwy.lengthM / 2 + (li / 8) * rwy.lengthM;
        for (const side of [-1, 1]) {
          const q = project(lx, rwy.cy + side * rwy.widthM / 2); if (!q) continue;
          ctx.fillStyle = li === 0 ? "#58d977" : li === 8 ? "#ff5a2e" : "#ffe9a3";
          ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(2, 5.5 * q.sc), 0, 6.283); ctx.fill();
        }
      }
      if (c.sc > 0.3) { // threshold numbers, readable on approach
        const n09 = project(rwy.cx - rwy.lengthM / 2 + 52, rwy.cy);
        const n27 = project(rwy.cx + rwy.lengthM / 2 - 52, rwy.cy);
        if (n09) shadowText(rwy.westNumber, n09.x, n09.y, Math.max(13, 30 * n09.sc), "#ffffff", "center", 900);
        if (n27) shadowText(rwy.eastNumber, n27.x, n27.y, Math.max(13, 30 * n27.sc), "#ffffff", "center", 900);
      }
    }
    // village houses cluster
    if (c.sc > 0.2) {
      for (let hh = 0; hh < 7; hh++) {
        const q = project(isl.x + (hh - 3) * 44, isl.y + isl.ry * 0.34 + (hh % 2) * 30);
        if (!q) continue; const s = 17 * q.sc;
        ctx.fillStyle = "#f4e3c2"; ctx.fillRect(q.x - s / 2, q.y - s * 0.7, s, s * 0.7);
        ctx.fillStyle = "#b5462e"; ctx.beginPath(); ctx.moveTo(q.x - s * 0.65, q.y - s * 0.7); ctx.lineTo(q.x, q.y - s * 1.25); ctx.lineTo(q.x + s * 0.65, q.y - s * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffd166"; ctx.fillRect(q.x - s * 0.14, q.y - s * 0.45, s * 0.28, s * 0.3);
      }
    }
    if (c.sc > 0.3 && c.fwd > 60) shadowText(isl.name.toUpperCase(), c.x, c.y - 118 * c.sc, Math.max(13, 25 * c.sc), "#ffffff", "center", 800);
  }
  // trees (only near ones, cheap)
  for (const tr of TREES) {
    const q = project(tr.x, tr.y); if (!q || q.fwd < -40 || q.fwd > 2100 || q.sc < 0.3) continue;
    const s = 15 * q.sc * tr.s;
    ctx.fillStyle = "rgba(30,90,45,0.9)";
    ctx.beginPath(); ctx.moveTo(q.x, q.y - s * 1.7); ctx.lineTo(q.x - s * 0.55, q.y); ctx.lineTo(q.x + s * 0.55, q.y); ctx.closePath(); ctx.fill();
  }
}
function drawIslandFeature(isl, c, dusk) {
  const s = c.sc;
  if (isl.kind === "volcano") {
    ctx.fillStyle = "#6e4630"; ctx.beginPath();
    ctx.moveTo(c.x - 190 * s, c.y + 40 * s); ctx.lineTo(c.x - 42 * s, c.y - 190 * s); ctx.lineTo(c.x + 42 * s, c.y - 190 * s); ctx.lineTo(c.x + 190 * s, c.y + 40 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ff7b33"; ctx.beginPath(); ctx.ellipse(c.x, c.y - 190 * s, 44 * s, 13 * s, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#ff9a3d"; ctx.lineWidth = Math.max(2, 7 * s); ctx.beginPath();
    ctx.moveTo(c.x + 10 * s, c.y - 182 * s); ctx.quadraticCurveTo(c.x + 70 * s, c.y - 90 * s, c.x + 46 * s, c.y + 30 * s); ctx.stroke();
  } else if (isl.kind === "farm valley") {
    for (let i = -3; i <= 3; i++) {
      const a = project(isl.x + i * isl.rx * 0.24, isl.y - isl.ry * 0.72), b = project(isl.x + i * isl.rx * 0.24, isl.y + isl.ry * 0.72);
      if (a && b) { ctx.strokeStyle = i % 2 ? "rgba(255,220,130,0.5)" : "rgba(90,150,60,0.55)"; ctx.lineWidth = Math.max(3, 26 * s); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
  } else if (isl.kind === "rice terraces") {
    for (let i = 1; i <= 4; i++) if (islandPath(isl, 1 - i * 0.16)) { ctx.strokeStyle = i % 2 ? "rgba(255,240,170,0.55)" : "rgba(70,130,60,0.6)"; ctx.lineWidth = Math.max(2, 9 * s); ctx.stroke(); }
  } else if (isl.kind === "harbour city") {
    for (let i = 0; i < 9; i++) {
      const q = project(isl.x + (i - 4) * 72, isl.y - 40 + (i % 3) * 46); if (!q) continue;
      const bh = (46 + (i * 37) % 70) * q.sc, bw = 34 * q.sc;
      ctx.fillStyle = ["#d9c8a9", "#b8c4cc", "#e3b48a"][i % 3]; ctx.fillRect(q.x - bw / 2, q.y - bh, bw, bh);
      ctx.fillStyle = "#ffd166"; for (let wy = 0; wy < 4; wy++) ctx.fillRect(q.x - bw * 0.3, q.y - bh + 8 * q.sc + wy * bh / 4.4, bw * 0.22, bh * 0.12);
    }
  } else if (isl.kind === "lighthouse rock") {
    const q = project(isl.x, isl.y - 60); if (q) {
      const lh = 150 * q.sc;
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? "#e8e2d4" : "#c93b4a"; ctx.fillRect(q.x - 15 * q.sc, q.y - lh + i * lh / 4, 30 * q.sc, lh / 4); }
      ctx.fillStyle = "#ffe9a3"; ctx.beginPath(); ctx.arc(q.x, q.y - lh - 8 * q.sc, 13 * q.sc, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(255,233,163,0.35)"; ctx.beginPath(); ctx.moveTo(q.x, q.y - lh - 8 * q.sc);
      ctx.lineTo(q.x + 320 * q.sc, q.y - lh - 52 * q.sc); ctx.lineTo(q.x + 320 * q.sc, q.y - lh + 30 * q.sc); ctx.closePath(); ctx.fill();
    }
  } else if (isl.kind === "glacier lake") {
    if (islandPath(isl, 0.42)) { ctx.fillStyle = dusk ? "#7fa8c9" : "#bfe8f2"; ctx.fill(); }
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.moveTo(c.x - 120 * s, c.y - 30 * s); ctx.lineTo(c.x - 40 * s, c.y - 150 * s); ctx.lineTo(c.x + 30 * s, c.y - 30 * s); ctx.closePath(); ctx.fill();
  } else if (isl.kind === "coral atoll") {
    if (islandPath(isl, 0.55)) { ctx.fillStyle = "rgba(90,200,205,0.75)"; ctx.fill(); }
  } else if (isl.kind === "desert strip") {
    ctx.strokeStyle = "rgba(255,235,190,0.7)"; ctx.lineWidth = Math.max(2, 8 * s);
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(c.x - 300 * s, c.y + (i * 52 - 40) * s); ctx.quadraticCurveTo(c.x, c.y + (i * 52 - 86) * s, c.x + 300 * s, c.y + (i * 52 - 40) * s); ctx.stroke(); }
  }
}
function drawZones() {
  const sorted = [...ZONES].sort((a, b) => Math.hypot(b.x - S.x, b.y - S.y) - Math.hypot(a.x - S.x, a.y - S.y));
  for (const z of sorted) {
    const q = project(z.x, z.y); if (!q || q.fwd < -80 || q.fwd > 3600) continue;
    const r = Math.max(3, 62 * q.sc), green = S.doused.has(z.id);
    const wet = S.zoneWet.get(z.id) || 0;
    if (green) {
      ctx.fillStyle = "rgba(46,190,90,0.95)"; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.42, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2e7d43";
      for (let i = 0; i < 5; i++) { const tx = q.x + (i - 2) * r * 0.34, ts = r * 0.5; ctx.beginPath(); ctx.moveTo(tx, q.y - ts); ctx.lineTo(tx - ts * 0.32, q.y + r * 0.16); ctx.lineTo(tx + ts * 0.32, q.y + r * 0.16); ctx.closePath(); ctx.fill(); }
      if (q.sc > 0.42) text("✓", q.x, q.y - r * 0.85, Math.max(13, 24 * q.sc), "#baffc9", "center", 900);
    } else {
      ctx.fillStyle = wet > 0.1 ? "rgba(90,70,50,0.9)" : "rgba(70,38,24,0.92)";
      ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.42, 0, 0, 6.283); ctx.fill();
      // flames: layered teardrops, flicker by time + zone id
      const fl = 1 + 0.16 * Math.sin(S.t * 9 + z.id * 1.7);
      for (let i = 0; i < 5; i++) {
        const fx = q.x + (i - 2) * r * 0.36, fh = r * (1.15 - Math.abs(i - 2) * 0.18) * fl * (0.7 + z.intensity * 0.12);
        ctx.fillStyle = i % 2 ? "#ff7b33" : "#e83e1e";
        ctx.beginPath(); ctx.moveTo(fx - r * 0.2, q.y + r * 0.14);
        ctx.quadraticCurveTo(fx - r * 0.26, q.y - fh * 0.55, fx, q.y - fh);
        ctx.quadraticCurveTo(fx + r * 0.26, q.y - fh * 0.55, fx + r * 0.2, q.y + r * 0.14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffd166";
        ctx.beginPath(); ctx.moveTo(fx - r * 0.1, q.y + r * 0.12);
        ctx.quadraticCurveTo(fx, q.y - fh * 0.62, fx + r * 0.1, q.y + r * 0.12); ctx.closePath(); ctx.fill();
      }
      // smoke column
      ctx.fillStyle = "rgba(55,50,55,0.42)";
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(q.x + i * r * 0.22 + Math.sin(S.t + z.id) * 3, q.y - r * (1.25 + i * 0.55), r * (0.34 + i * 0.14), r * 0.24, 0, 0, 6.283); ctx.fill(); }
      if (q.sc > 0.5) shadowText(`Z${z.id}`, q.x, q.y + r * 0.62, 14, "#ffd9c2", "center", 800);
    }
  }
  // landmark markers + labels when close
  for (const lm of LANDMARKS) {
    const q = project(lm.x, lm.y); if (!q || q.fwd < 40 || q.fwd > 1900 || q.sc < 0.34) continue;
    ctx.fillStyle = "rgba(8,28,42,0.78)"; rr(q.x - 8, q.y - 30 * q.sc - 11, 16, 16, 5); ctx.fill();
    text(lm.icon, q.x, q.y - 30 * q.sc - 3, 12, "#ffd166", "center", 800);
    if (q.sc > 0.68 && q.fwd < 1500 && q.x > 175 && q.x < W - 175) shadowText(lm.name, Math.max(110, Math.min(W - 110, q.x)), q.y - 30 * q.sc - 24, 13, "#ffffff", "center", 700);
  }
}
function drawPlane(cx, cy, scale, bank, p) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(bank * 0.55); ctx.scale(scale, scale);
  // shadow handled by caller; tail fin
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.moveTo(-8, -118); ctx.lineTo(14, -168); ctx.lineTo(34, -112); ctx.lineTo(16, -84); ctx.closePath(); ctx.fill();
  ctx.fillStyle = p.stripe; ctx.fillRect(-2, -150, 22, 12);
  // rear stabilisers
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.moveTo(-118, -78); ctx.lineTo(-14, -96); ctx.lineTo(14, -96); ctx.lineTo(118, -78); ctx.lineTo(104, -58); ctx.lineTo(-104, -58); ctx.closePath(); ctx.fill();
  // main wings (swept, dihedral by bank)
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, p.color); wingGrad.addColorStop(0.5, p.stripe); wingGrad.addColorStop(1, p.color);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-268, 26); ctx.lineTo(-58, -34); ctx.lineTo(58, -34); ctx.lineTo(268, 26);
  ctx.lineTo(244, 58); ctx.lineTo(52, 16); ctx.lineTo(-52, 16); ctx.lineTo(-244, 58); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(40,20,10,0.35)"; ctx.lineWidth = 3; ctx.stroke();
  // wing floats + engines
  for (const ex of [-150, 150]) {
    ctx.fillStyle = "#33414e"; rr(ex - 30, -6, 60, 44, 16); ctx.fill();
    ctx.fillStyle = "rgba(220,235,245,0.5)"; ctx.beginPath(); ctx.ellipse(ex, 16, 40, 40, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(ex, 16, 40, 40, 0, 0, 6.283); ctx.stroke();
    ctx.fillStyle = "#1c2733"; ctx.beginPath(); ctx.arc(ex, 16, 8, 0, 6.283); ctx.fill();
    ctx.fillStyle = p.color; rr(ex - 9, 58, 18, 40, 8); ctx.fill();
  }
  // fuselage (seen from behind-above, nose away = up-screen)
  const fg = ctx.createLinearGradient(-52, 0, 52, 0);
  fg.addColorStop(0, p.color); fg.addColorStop(0.42, p.stripe); fg.addColorStop(0.58, "#ffffff"); fg.addColorStop(1, p.color);
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -176);
  ctx.bezierCurveTo(44, -150, 54, -70, 50, 30);
  ctx.bezierCurveTo(47, 96, 30, 138, 0, 146);
  ctx.bezierCurveTo(-30, 138, -47, 96, -50, 30);
  ctx.bezierCurveTo(-54, -70, -44, -150, 0, -176);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(40,20,10,0.3)"; ctx.lineWidth = 3; ctx.stroke();
  // cockpit glass + windows
  ctx.fillStyle = "#173f5f"; ctx.beginPath(); ctx.ellipse(0, -128, 30, 34, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = "rgba(170,225,255,0.85)"; ctx.beginPath(); ctx.ellipse(-9, -140, 13, 18, -0.4, 0, 6.283); ctx.fill();
  ctx.fillStyle = "#24506e";
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-34, -66 + i * 34, 7, 0, 6.283); ctx.arc(34, -66 + i * 34, 7, 0, 6.283); ctx.fill(); }
  // belly tank with water level — the signature hardware
  const frac = Math.max(0, Math.min(1, S.tank / p.tank));
  ctx.fillStyle = "#22384a"; rr(-34, 62, 68, 76, 18); ctx.fill();
  ctx.save(); rr(-34, 62, 68, 76, 18); ctx.clip();
  ctx.fillStyle = "#35b6e8"; ctx.fillRect(-34, 62 + 76 * (1 - frac), 68, 76 * frac);
  ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fillRect(-34, 62 + 76 * (1 - frac), 68, 5);
  ctx.restore();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; rr(-34, 62, 68, 76, 18); ctx.stroke();
  text("H₂O", 0, 96, 21, "#ffffff", "center", 900);
  // scoop probes
  if (S.scooping) { ctx.strokeStyle = "#d7f3ff"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-20, 132); ctx.lineTo(-30, 178); ctx.moveTo(20, 132); ctx.lineTo(30, 178); ctx.stroke(); }
  ctx.restore();
}
// Chase-camera plane placement: smaller, lower, banked — the terrain,
// target ring and runway ahead stay in frame instead of hiding behind it.
function planeScreen() {
  return { cx: W / 2 - S.bank * 90, cy: 520 - S.alt * 0.45, scale: 0.54 };
}
function drawRainCurtain() {
  if (!S.dropping && S.rain.length === 0) return;
  const p = plane(), ps = planeScreen();
  const sol = dropSolution(S, weather().wind), land = project(sol.x, sol.y);
  const topY = ps.cy + 44;
  const botX = land ? land.x : ps.cx + weather().wind * 2.2;
  const botY = land ? Math.max(ps.cy + 215, Math.min(652, land.y + 34)) : 648;
  const grad = ctx.createLinearGradient(0, topY, 0, botY);
  grad.addColorStop(0, "rgba(150,225,255,0.78)"); grad.addColorStop(1, "rgba(60,165,240,0.42)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(ps.cx - p.dropWidth * 0.52, topY); ctx.lineTo(ps.cx + p.dropWidth * 0.52, topY);
  ctx.lineTo(botX + p.dropWidth * 1.25, botY);
  ctx.lineTo(botX - p.dropWidth * 1.25, botY); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(200,240,255,0.85)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
  for (const q of S.rain) { ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.045, q.y - 26); ctx.stroke(); }
  ctx.strokeStyle = "rgba(225,248,255,0.9)"; ctx.lineWidth = 3;
  for (let i = 0; i < 46; i++) {
    const f = ((i * 37) % 100) / 100, g = ((i * 53 + Math.floor(S.t * 14)) % 100) / 100;
    const sx = ps.cx + (f - 0.5) * p.dropWidth * (0.9 + g * 1.5) + (botX - ps.cx) * g;
    const sy = topY + g * (botY - topY);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy - 30); ctx.stroke();
  }
  // splash mist where the curtain lands — inside the DROP reticle
  ctx.fillStyle = "rgba(230,250,255,0.5)";
  for (let i = 0; i < 12; i++) { const mx = botX + (i - 5.5) * p.dropWidth * 0.16; ctx.beginPath(); ctx.ellipse(mx, botY - 4 + (i % 3) * 5, 34, 9, 0, 0, 6.283); ctx.fill(); }
}
// Targeting overlay: pulsing ring + brackets on the nearest burning zone,
// dashed DROP reticle where the rain will land, runway tag ahead.
function drawTargeting() {
  const p = plane(), z = nearestBurning();
  if (z) {
    const q = project(z.x, z.y);
    if (q && q.fwd > -40 && q.fwd < 3400) {
      const dist = Math.round(Math.hypot(z.x - S.x, z.y - S.y));
      const rx = Math.max(44, targetRingRadiusM(p.dropWidth) * q.sc * 0.92), ry = rx * 0.42;
      const pulse = 1 + 0.07 * Math.sin(S.t * 5);
      ctx.strokeStyle = "#ff7b33"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(q.x, q.y, rx * pulse, ry * pulse, 0, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = "rgba(255,209,102,0.9)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(q.x, q.y, rx * 0.72, ry * 0.72, 0, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.lineCap = "round";
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const bx = q.x + sx * (rx + 12), by = q.y + sy * (ry + 12);
        ctx.beginPath(); ctx.moveTo(bx - sx * 24, by); ctx.lineTo(bx, by); ctx.lineTo(bx, by - sy * 18); ctx.stroke();
      }
      const label = `TARGET Z${z.id} · ${dist} m`;
      panel(q.x - 104, q.y - ry - 52, 208, 34, "rgba(66,26,10,0.88)");
      text(label, q.x, q.y - ry - 35, 18, "#ffd9c2", "center", 900);
    }
  }
  // DROP reticle: predicted rain landing ellipse (throw + wind drift)
  const sol = dropSolution(S, weather().wind), land = project(sol.x, sol.y);
  if (land && S.tank > 0) {
    const rx = Math.max(40, p.dropWidth * land.sc * 0.92), ry = rx * 0.34;
    ctx.strokeStyle = "#35b6e8"; ctx.lineWidth = 3.5; ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.ellipse(land.x, land.y, rx, ry, 0, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "#c9f2ff"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(land.x - 16, land.y); ctx.lineTo(land.x + 16, land.y);
    ctx.moveTo(land.x, land.y - 12); ctx.lineTo(land.x, land.y + 12); ctx.stroke();
    const label = `DROP +${Math.round(sol.throwM)} m · fall ${sol.fallS.toFixed(1)} s · drift ${Math.round(sol.driftM)} m`;
    panel(land.x - 168, land.y + ry + 8, 336, 32, "rgba(8,40,60,0.88)");
    text(label, land.x, land.y + ry + 24, 16, "#9fe8ff", "center", 900);
  }
  // nearest runway tag when it is ahead of the nose
  const near = nearestRunway(S.x, S.y), rq = project(near.runway.cx, near.runway.cy);
  if (rq && rq.fwd > 120 && rq.fwd < 2600 && rq.sc > 0.3) {
    const label = `${near.runway.name} ${near.distM}m · land = fuel+repair`;
    const tagX = Math.max(176, Math.min(W - 176, rq.x - 252));
    panel(tagX - 164, rq.y + 24, 328, 32, "rgba(8,28,42,0.85)");
    text(label, tagX, rq.y + 40, 15, "#ffe9a3", "center", 800);
  }
}
function gauge(cx, cy, r, label, value, frac, color) {
  ctx.fillStyle = "rgba(10,26,40,0.82)"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.beginPath();
  ctx.arc(cx, cy, r - 7, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.max(0, Math.min(1, frac))); ctx.stroke();
  text(value, cx, cy - 4, r * 0.52, "#ffffff", "center", 900);
  text(label, cx, cy + r * 0.52, 11, "#bfe3f5", "center", 800);
}

// ---- dense instrument rails: every panel full of live numbers ------------
function drawFireLedger(x, y, w) {
  const rows = [...ZONES].filter((z) => !S.doused.has(z.id))
    .map((z) => ({ z, d: Math.round(Math.hypot(z.x - S.x, z.y - S.y)) }))
    .sort((a, b) => a.d - b.d).slice(0, 7);
  panel(x, y, w, 196);
  text(`FIRE LEDGER · ${96 - S.doused.size} BURNING`, x + 12, y + 17, 14, "#ffb59a", "left", 900);
  text("ZONE        INT   DIST    WET", x + 12, y + 37, 10.5, "#8fc3dd", "left", 700);
  rows.forEach((r, i) => {
    const ry = y + 56 + i * 20, wet = Math.min(1, (S.zoneWet.get(r.z.id) || 0) / (0.55 + r.z.intensity * 0.16));
    text(`Z${r.z.id} ${ISLANDS[r.z.island].name.split(" ")[0]}`, x + 12, ry, 12, "#ffffff", "left", 700);
    text("▮".repeat(r.z.intensity), x + 108, ry, 11, "#ff7b33", "left", 900);
    text(`${r.d}m`, x + 158, ry, 12, "#ffd9c2", "left", 700);
    rr(x + 202, ry - 5, 38, 9, 4); ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fill();
    if (wet > 0) { rr(x + 202, ry - 5, 38 * wet, 9, 4); ctx.fillStyle = "#35b6e8"; ctx.fill(); }
  });
}
function drawIslandBoard(x, y, w) {
  panel(x, y, w, 196);
  text("ISLAND BOARD · GREEN / 8", x + 12, y + 17, 14, "#baffc9", "left", 900);
  ISLANDS.forEach((isl, i) => {
    const col = i < 6 ? 0 : 1, row = i % 6;
    const cx = x + 12 + col * 122, ry = y + 42 + row * 25;
    const green = ZONES.filter((z) => z.island === i && S.doused.has(z.id)).length;
    text(isl.name.split(" ").slice(0, 2).join(" "), cx, ry, 10.5, "#eaf6ff", "left", 700);
    rr(cx, ry + 8, 108, 7, 3); ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fill();
    if (green) { rr(cx, ry + 8, 108 * green / 8, 7, 3); ctx.fillStyle = green === 8 ? "#58d977" : "#a9d657"; ctx.fill(); }
    text(`${green}/8`, cx + 108, ry, 10.5, green === 8 ? "#baffc9" : "#ffd9c2", "right", 900);
  });
}
function drawPhysicsStrip(x, y, w) {
  const ph = phys(), p = plane();
  panel(x, y, w, 54);
  const cells = [
    ["GROSS", `${(ph.grossKg / 1000).toFixed(1)}t`], ["STALL", `${ph.stallKt}kt`],
    ["CLIMB", `${(S.climbRate / 3.4 || 0).toFixed(1)}m/s`], ["WING", `${ph.wingLoad}kg/m²`],
    ["TURN", `${ph.turnDeg}°/s`], ["FUEL", `${Math.round(S.fuelKg)}kg`],
    ["ENG", `${Math.round(612 + S.throttle * 338 + (S.tank / p.tank) * 46)}°C`],
    ["SORTIE", `${S.sortie.toLocaleString()}/${SORTIES.toLocaleString()}`],
  ];
  const cw = w / cells.length;
  cells.forEach((c, i) => {
    text(c[0], x + cw * i + cw / 2, y + 15, 10, "#8fc3dd", "center", 800);
    text(c[1], x + cw * i + cw / 2, y + 36, 15, c[0] === "STALL" && S.speed < ph.stallKt + 12 ? "#ff9a8a" : "#ffffff", "center", 900);
  });
}
function drawDecisionCard(x, y, w) {
  if (!S.fault) return;
  const f = S.fault;
  panel(x, y, w, 158, "rgba(66,26,10,0.94)");
  ctx.strokeStyle = "#ff7b33"; ctx.lineWidth = 2.5; rr(x, y, w, 158, 12); ctx.stroke();
  text(`⚠ FAULT ${f.id}/36 · ${f.lamp}`, x + 16, y + 22, 15, "#ffb59a", "left", 900);
  text(f.name, x + w - 16, y + 22, 17, "#ffffff", "right", 900);
  text(f.effect, x + 16, y + 46, 14, "#ffd9c2", "left", 700);
  f.choices.forEach((c, i) => {
    const cy = y + 72 + i * 28;
    rr(x + 12, cy - 12, w - 24, 24, 7);
    ctx.fillStyle = i === 0 ? "rgba(255,123,51,0.35)" : "rgba(255,255,255,0.10)"; ctx.fill();
    text(`${7 + i}`, x + 26, cy, 15, "#ffd166", "center", 900);
    text(c.label, x + 44, cy, 14, "#ffffff", "left", 800);
    text(c.note, x + w - 20, cy, 13, "#9fe8ff", "right", 800);
    S.buttons.push({ x: x + 12, y: cy - 12, w: w - 24, h: 24, act: () => decide(i) });
  });
}
function drawHUD(cockpit) {
  const p = plane(), target = MODES[S.mode].target;
  // compass strip top-centre
  panel(W / 2 - 190, 12, 380, 40);
  const hdg = ((Math.atan2(Math.cos(S.heading), -Math.sin(S.heading)) * 180 / Math.PI) + 360) % 360;
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round((hdg + d + 360) % 360);
    const label = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : deg === 270 ? "W" : String(deg);
    text(label, W / 2 + d * 2.9, 32, deg % 90 === 0 ? 17 : 12, deg % 90 === 0 ? "#ffd166" : "#cfe9f7", "center", 800);
  }
  ctx.fillStyle = "#ff7b33"; ctx.beginPath(); ctx.moveTo(W / 2 - 7, 52); ctx.lineTo(W / 2 + 7, 52); ctx.lineTo(W / 2, 62); ctx.closePath(); ctx.fill();
  // top-left identity + objective
  panel(14, 12, 318, 86);
  text("EMBERWING", 28, 34, 24, "#ffd166", "left", 900);
  text(`${MODES[S.mode].name} · ${weather().name} ${weather().wind}kt`, 28, 58, 13.5, "#eaf6ff", "left", 700);
  text(`Mission ${S.mission + 1}/60 · ${p.name} · faults ${S.faultsSeen}/36`, 28, 80, 13, "#bfe3f5", "left", 600);
  // top-right score block
  panel(W - 332, 12, 318, 86);
  text(`ZONES ${S.doused.size}/96`, W - 28, 34, 25, "#baffc9", "right", 900);
  text(`Target ${target} · Score ${S.score.toLocaleString()} · Stamps ${stampsEarned()}/120`, W - 28, 58, 14, "#eaf6ff", "right", 700);
  const tl = S.timeLeft === Infinity ? "FREE FLIGHT" : `${Math.floor(S.timeLeft / 60)}:${String(Math.max(0, Math.floor(S.timeLeft % 60))).padStart(2, "0")} left`;
  text(`${tl} · Village ${Math.max(0, Math.round(S.village))}%`, W - 28, 80, 14, S.village < 35 ? "#ff9a8a" : "#bfe3f5", "right", 700);
  // bottom-left instruments (cockpit has its own lit dashboard)
  if (!cockpit) {
  gauge(66, H - 66, 48, "ALT m", String(Math.round(S.alt)), S.alt / 320, "#35b6e8");
  gauge(168, H - 66, 48, "SPD kt", String(Math.round(S.speed)), S.speed / 280, "#ffd166");
  gauge(270, H - 66, 48, "HDG°", String(Math.round(hdg)).padStart(3, "0"), hdg / 360, "#7ee2a0");
  // bottom-right tank + wind
  panel(W - 348, H - 118, 334, 104);
  text(`BELLY TANK  ${Math.round(S.tank)} / ${p.tank} t`, W - 330, H - 94, 17, "#eaf6ff", "left", 900);
  rr(W - 330, H - 78, 298, 22, 8); ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fill();
  const frac = S.tank / p.tank;
  if (frac > 0) { rr(W - 330, H - 78, 298 * frac, 22, 8); ctx.fillStyle = "#35b6e8"; ctx.fill(); }
  text((S.scooping ? "SCOOPING THE SEA…" : S.dropping ? "RAIN CURTAIN AWAY!" : S.tank <= 0 ? "Hold Shift low over sea to scoop" : "Space = drop rain · Shift = scoop") + ` · wind ${weather().wind}kt`, W - 330, H - 42, 13.5, S.dropping ? "#9fe8ff" : "#bfe3f5", "left", 700);
  const solHud = dropSolution(S, weather().wind), rwyHud = nearestRunway(S.x, S.y);
  text(`DROP +${Math.round(solHud.throwM)}m · ${solHud.fallS.toFixed(1)}s · drift ${Math.round(solHud.driftM)}m · ${rwyHud.runway.name} ${rwyHud.distM}m`, W - 330, H - 22, 11.5, "#ffe9a3", "left", 700);
  }
  // stall warning: flashes when speed closes on the (weight-driven) stall
  if (S.stallWarn && S.screen === "flight" && Math.sin(S.t * 9) > -0.25) {
    const ph2 = phys();
    panel(W / 2 - 210, 196, 420, 42, "rgba(120,18,8,0.92)");
    text(`⚠ STALL ${ph2.stallKt} kt · margin ${stallMarginKt(S.speed, ph2.stallKt)} kt — nose down / throttle up`, W / 2, 217, 16, "#ffe1d6", "center", 900);
  }
  // nearest-fire arrow
  const z = nearestBurning();
  if (z && S.screen === "flight") {
    let dh = Math.atan2(z.y - S.y, z.x - S.x) - S.heading;
    ctx.save(); ctx.translate(W / 2, 96); ctx.rotate(dh + Math.PI / 2);
    ctx.fillStyle = "#ff7b33"; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9, 9); ctx.lineTo(-9, 9); ctx.closePath(); ctx.fill(); ctx.restore();
    shadowText(`fire ${Math.round(Math.hypot(z.x - S.x, z.y - S.y))} m`, W / 2, 122, 13, "#ffd9c2", "center", 800);
  }
  if (S.popupT > 0 && !S.fault) {
    panel(W / 2 - 215, 138, 430, 46, "rgba(18,84,44,0.88)");
    text(S.popup, W / 2, 161, 24, "#eaffea", "center", 900);
  } else if (S.messageT > 0 && S.message && !S.fault) {
    panel(W / 2 - 330, 138, 660, 40);
    text(S.message, W / 2, 158, 16, "#ffffff", "center", 700);
  }
  if (!cockpit) {
    drawFireLedger(14, 110, 252);
    drawIslandBoard(W - 266, 110, 252);
    drawPhysicsStrip(330, H - 96, 590);
    if (S.fault) drawDecisionCard(W / 2 - 310, 196, 620);
    text("Arrows/WASD fly · Shift scoop · Space rain · land slow on runway = fuel + repair · C cockpit · M atlas", W / 2, H - 14, 13, "rgba(255,255,255,0.85)", "center", 600);
  }
}
function drawFlight() {
  const dusk = S.weather === 6 || SHOT === "cockpit";
  drawSky(dusk); drawSea(dusk); drawIslands(dusk); drawZones();
  // weather tint + storm rain streaks
  ctx.fillStyle = weather().tint; ctx.fillRect(0, 0, W, H);
  if (weather().rain) {
    ctx.strokeStyle = "rgba(200,230,255,0.4)"; ctx.lineWidth = 2;
    for (let i = 0; i < 70; i++) { const rx = (i * 173 + S.t * 620) % W, ry = (i * 97 + S.t * 900) % H; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 24); ctx.stroke(); }
  }
  if (S.cockpit) { drawCockpit(dusk); drawHUD(true); return; }
  // plane shadow on sea/land below, then the banked chase-view aircraft
  const ps = planeScreen();
  ctx.fillStyle = "rgba(6,30,45,0.35)";
  ctx.beginPath(); ctx.ellipse(ps.cx + 30, 644, 150 - S.alt * 0.18, 22, 0, 0, 6.283); ctx.fill();
  drawPlane(ps.cx, ps.cy, ps.scale, S.bank, plane());
  drawRainCurtain();
  drawTargeting();
  // scoop spray
  ctx.fillStyle = "rgba(230,250,255,0.9)";
  for (const q of S.spray) { ctx.beginPath(); ctx.arc(q.x, q.y, 3.4, 0, 6.283); ctx.fill(); }
  if (S.scooping) shadowText("SCOOPING THE SEA — TANK FILLING", W / 2, ps.cy - 118, 20, "#c9f2ff", "center", 900);
  drawHUD();
}
function drawCockpit(dusk) {
  // windshield frame
  ctx.fillStyle = "#14232f";
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 130); ctx.quadraticCurveTo(W / 2, 46, 0, 130); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, 54, H); ctx.fillRect(W - 54, 0, 54, H);
  ctx.fillStyle = "#1d3342"; ctx.fillRect(54, 0, 10, H); ctx.fillRect(W - 64, 0, 10, H);
  ctx.fillStyle = "#14232f"; ctx.fillRect(W / 2 - 5, 40, 10, 96);
  // dashboard
  const dg = ctx.createLinearGradient(0, 500, 0, H);
  dg.addColorStop(0, "#2b4256"); dg.addColorStop(1, "#101e2a");
  ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, 556); ctx.quadraticCurveTo(W / 2, 492, W, 556); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 556); ctx.quadraticCurveTo(W / 2, 492, W, 556); ctx.stroke();
  const p = plane();
  const hdgC = ((Math.atan2(Math.cos(S.heading), -Math.sin(S.heading)) * 180 / Math.PI) + 360) % 360;
  gauge(262, 612, 52, "ALT m", String(Math.round(S.alt)), S.alt / 320, "#35b6e8");
  gauge(382, 600, 52, "SPD kt", String(Math.round(S.speed)), S.speed / 280, "#ffd166");
  gauge(502, 612, 52, "HDG°", String(Math.round(hdgC)).padStart(3, "0"), hdgC / 360, "#7ee2a0");
  gauge(622, 600, 52, "TANK t", String(Math.round(S.tank)), S.tank / p.tank, "#35b6e8");
  gauge(742, 612, 52, "WIND kt", String(weather().wind), weather().wind / 40, "#ff9a8a");
  gauge(862, 600, 52, "ZONES", `${S.doused.size}/96`, S.doused.size / 96, "#7ee2a0");
  // artificial horizon
  ctx.save(); rr(952, 552, 150, 104, 14); ctx.clip();
  ctx.fillStyle = "#7ec8ee"; ctx.fillRect(952, 552, 150, 52 + S.bank * 26);
  ctx.fillStyle = "#7a5a38"; ctx.fillRect(952, 604 + S.bank * 26, 150, 60);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(992, 604); ctx.lineTo(1027, 604); ctx.lineTo(1027, 616); ctx.moveTo(1062, 604); ctx.lineTo(1027, 604); ctx.stroke();
  ctx.restore(); rr(952, 552, 150, 104, 14); ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  text("HORIZON", 1027, 672, 12, "#bfe3f5", "center", 800);
  // yoke (small, low, never covering gauges)
  ctx.save(); ctx.translate(W / 2, 714); ctx.rotate(S.bank * 0.7);
  ctx.strokeStyle = "#0c161f"; ctx.lineWidth = 15; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 26, 74, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 6.283); ctx.fill(); ctx.restore();
  // annunciator panel: 36 fault lamps, lit = seen this sortie
  panel(66, 150, 232, 322, "rgba(10,26,40,0.88)");
  text("ANNUNCIATOR · 36 FAULTS", 80, 170, 13, "#ffb59a", "left", 900);
  FAULTS.forEach((f, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const lx = 78 + col * 72, ly = 186 + row * 21;
    const lit = S.fault && S.fault.id === f.id, seen = f.id <= S.faultsSeen;
    rr(lx, ly, 66, 17, 4);
    ctx.fillStyle = lit ? "#e83e1e" : seen ? "rgba(255,209,102,0.55)" : "rgba(255,255,255,0.10)"; ctx.fill();
    text(f.lamp, lx + 33, ly + 9, 9, lit ? "#ffffff" : seen ? "#3a2a08" : "#9fc6da", "center", 900);
  });
  text(`decisions made ${S.decisions}`, 80, 452, 12, "#bfe3f5", "left", 700);
  // checklist + live numbers panel
  panel(W - 298, 150, 232, 322, "rgba(10,26,40,0.88)");
  text("SCOOP → RAIN CHECKLIST", W - 284, 170, 13, "#baffc9", "left", 900);
  const ph = phys();
  const checks = [
    [`Tank ${Math.round(S.tank)}/${p.tank + S.mods.tankCap} t`, S.tank > p.tank * 0.5],
    [`Gross ${(ph.grossKg / 1000).toFixed(1)} t`, true],
    [`Stall ${ph.stallKt} kt · spd ${Math.round(S.speed)}`, S.speed > ph.stallKt + 15],
    [`Climb ${(S.climbRate / 3.4 || 0).toFixed(1)} m/s`, S.climbRate > 0],
    [`Alt ${Math.round(S.alt)} m ${S.alt > 30 ? "· drop ok" : "· scoop ht"}`, S.alt > 30],
    [`Wind ${weather().wind} kt drift ${Math.round(weather().wind * 2.4)} m`, weather().wind < 20],
    [`Fuel ${Math.round(S.fuelKg)} kg`, S.fuelKg > 900],
    [`Village ${Math.max(0, Math.round(S.village))}%`, S.village > 40],
    [`Zones ${S.doused.size}/96 · target ${MODES[S.mode].target}`, S.doused.size >= MODES[S.mode].target / 2],
    [`${nearestRunway(S.x, S.y).runway.name} ${nearestRunway(S.x, S.y).distM}m fuel+repair`, S.fuelKg > 900],
  ];
  checks.forEach((c, i) => {
    text(c[1] ? "☑" : "☐", W - 284, 196 + i * 26, 15, c[1] ? "#58d977" : "#ffb59a", "left", 900);
    text(c[0], W - 262, 196 + i * 26, c[0].length > 27 ? 11.5 : 13.5, "#eaf6ff", "left", 700);
  });
  if (S.lastDecision) {
    text("LAST DECISION", W - 284, 452, 11, "#8fc3dd", "left", 800);
    const words = S.lastDecision.split(" ");
    text(words.slice(0, 6).join(" "), W - 284, 468, 11, "#ffd166", "left", 700);
  }
  drawPhysicsStrip(330, 486, 620);
  if (S.fault) drawDecisionCard(W / 2 - 310, 168, 620);
  else shadowText("EMBERWING COCKPIT — fire line ahead, every lamp lit", W / 2, 196, 19, "#ffffff", "center", 800);
  if (S.dropping) shadowText("RAIN CURTAIN AWAY", W / 2, 430, 26, "#9fe8ff", "center", 900);
}
// ---- proof screens: atlas / hangar / ledger / album ------------------------
function mapXY(x, y) { return { x: 60 + (x + 4300) / 8600 * 840, y: 112 + (y + 4000) / 7600 * 530 }; }
function drawAtlas() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0e3a56"); g.addColorStop(1, "#08263c");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(140,210,240,0.16)"; ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(70 + i * 74, 108); ctx.lineTo(70 + i * 74, 650); ctx.stroke(); ctx.beginPath(); ctx.moveTo(60, 118 + i * 47); ctx.lineTo(900, 118 + i * 47); ctx.stroke(); }
  shadowText("ARCHIPELAGO ATLAS — 12 islands · 96 zones · 12 runways · 11,520 sorties", 36, 42, 27, "#ffd166", "left", 900);
  text(`● ${96 - S.doused.size} burning    ● ${S.doused.size} green again    ◆ landmark    ▬ runway (land = fuel + repair)    ✈ you`, 36, 78, 16, "#eaf6ff", "left", 700);
  ISLANDS.forEach((isl, i) => {
    const c = mapXY(isl.x, isl.y), rx = isl.rx / 8600 * 840, ry = isl.ry / 7600 * 530;
    ctx.fillStyle = "#ecd29a"; ctx.beginPath(); ctx.ellipse(c.x, c.y, rx * 1.07, ry * 1.07, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = islandGreen(i) ? "#4da35c" : isl.top;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1.5; ctx.stroke();
    if (isl.kind === "volcano") { ctx.fillStyle = "#ff7b33"; ctx.beginPath(); ctx.arc(c.x, c.y - ry * 0.3, 7, 0, 6.283); ctx.fill(); }
    if (isl.kind === "lighthouse rock") text("✦", c.x, c.y - ry * 0.4, 18, "#ffe9a3", "center", 900);
    const green = ZONES.filter((z) => z.island === i && S.doused.has(z.id)).length;
    isl._lx = c.x; isl._ly = c.y + ry + 8; isl._green = green;
  });
  for (const z of ZONES) {
    const q = mapXY(z.x, z.y), green = S.doused.has(z.id);
    ctx.fillStyle = green ? "#58d977" : "#ff5a2e";
    ctx.beginPath(); ctx.arc(q.x, q.y, 6.5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.stroke();
    text(green ? "✓" : "!", q.x, q.y + 0.5, 9, "#ffffff", "center", 900);
  }
  for (const lm of LANDMARKS) {
    const q = mapXY(lm.x, lm.y);
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#ffd166"; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
  }
  for (const isl of ISLANDS) {
    panel(isl._lx - 74, isl._ly, 148, 34, "rgba(6,24,38,0.82)");
    text(isl.name, isl._lx, isl._ly + 11, 13.5, "#ffffff", "center", 800);
    text(`${isl._green}/8 green · ${isl.village}`, isl._lx, isl._ly + 26, 10.5, isl._green === 8 ? "#baffc9" : "#ffd9c2", "center", 700);
  }
  const me = mapXY(S.x, S.y);
  ctx.save(); ctx.translate(me.x, me.y); ctx.rotate(S.heading + Math.PI / 2);
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(11, 11); ctx.lineTo(0, 5); ctx.lineTo(-11, 11); ctx.closePath(); ctx.fill(); ctx.restore();
  // right rail: landmarks + weather + tally
  panel(922, 108, 330, 542);
  text("36 LANDMARKS", 942, 132, 19, "#ffd166", "left", 900);
  LANDMARKS.forEach((lm, i) => {
    const col = i < 18 ? 0 : 1, row = i % 18;
    text(`${lm.icon} ${lm.name}`, 942 + col * 166, 160 + row * 19.5, 11, "#eaf6ff", "left", 600);
  });
  text("8 WEATHER PATTERNS", 942, 528, 17, "#ffd166", "left", 900);
  WEATHER.forEach((w, i) => {
    const wx = 942 + (i % 2) * 166, wy = 554 + Math.floor(i / 2) * 21;
    if (i === S.weather) { rr(wx - 4, wy - 9, 160, 18, 5); ctx.fillStyle = "rgba(53,182,232,0.30)"; ctx.fill(); }
    text(`${i === S.weather ? "▶" : "·"} ${w.name} ${w.wind}kt`, wx, wy, 12.5, i === S.weather ? "#9fe8ff" : "#cfe9f7", "left", 700);
    S.buttons.push({ x: wx - 4, y: wy - 9, w: 160, h: 18, act: () => { S.weather = i; S.sortie = (S.mission * 24 + S.planeIdx) * 8 + i + 1; say(`Weather ${w.name}: sortie ${S.sortie.toLocaleString()} / ${SORTIES.toLocaleString()}.`); } });
  });
  text(`Stamps ${stampsEarned()}/120 · Score ${S.score.toLocaleString()}`, 942, 636, 15, "#baffc9", "left", 800);
  text(`60 missions × 24 aircraft × 8 weathers = ${SORTIES.toLocaleString()} sorties · click weather to change · M / Esc back`, 36, H - 24, 15, "#bfe3f5", "left", 700);
}
function miniPlane(cx, cy, s, p) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.moveTo(-46, 10); ctx.lineTo(-8, -8); ctx.lineTo(8, -8); ctx.lineTo(46, 10); ctx.lineTo(38, 18); ctx.lineTo(-38, 18); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 30, 0, 0, 6.283); ctx.fillStyle = p.stripe; ctx.fill();
  ctx.fillStyle = "#173f5f"; ctx.beginPath(); ctx.ellipse(0, -18, 6, 8, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = "#35b6e8"; rr(-7, 10, 14, 15, 4); ctx.fill();
  ctx.restore();
}
function drawHangar() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#17344a"); g.addColorStop(1, "#0b2033");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  shadowText("HANGAR & LEDGER — 11,520 sorties · 24 aircraft · 60 missions", 32, 38, 29, "#ffd166", "left", 900);
  text(`Sortie ${S.sortie.toLocaleString()} / ${SORTIES.toLocaleString()} = mission × aircraft × weather · click aircraft/mission · T weather · H back`, 32, 70, 15, "#bfe3f5", "left", 700);
  // 24 aircraft grid 4 x 6
  AIRCRAFT.forEach((p, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 28 + col * 158, y = 92 + row * 74;
    const sel = i === S.planeIdx;
    rr(x, y, 148, 66, 10); ctx.fillStyle = sel ? "rgba(255,209,102,0.30)" : "rgba(255,255,255,0.08)"; ctx.fill();
    ctx.strokeStyle = sel ? "#ffd166" : "rgba(255,255,255,0.28)"; ctx.lineWidth = sel ? 3 : 1.2; ctx.stroke();
    miniPlane(x + 34, y + 30, 0.72, p);
    text(p.name, x + 66, y + 16, 12.5, "#ffffff", "left", 800);
    text(p.type, x + 66, y + 32, 10.5, "#bfe3f5", "left", 600);
    text(`tank ${p.tank}t · drop ${p.dropWidth}m`, x + 66, y + 48, 10.5, "#9fe8ff", "left", 700);
    text(`${(p.emptyKg / 1000).toFixed(0)}t empty · stall ${p.stallKt}kt`, x + 66, y + 61, 9.5, "#8fc3dd", "left", 600);
    S.buttons.push({ x, y, w: 148, h: 66, act: () => { S.planeIdx = i; say(`${p.name} selected: tank ${p.tank} t, scoop ${p.scoop}, turn ${p.turn}°/s, drop ${p.dropWidth} m.`); } });
  });
  // 60-mission ledger, two columns of 30
  panel(678, 92, 574, 444);
  text("60 RESCUE MISSIONS", 698, 116, 19, "#ffd166", "left", 900);
  MISSIONS.forEach((m, i) => {
    const col = i < 30 ? 0 : 1, row = i % 30;
    const x = 698 + col * 284, y = 140 + row * 13.1;
    if (i === S.mission) { rr(x - 5, y - 7, 278, 14, 4); ctx.fillStyle = "rgba(255,209,102,0.32)"; ctx.fill(); }
    text(`${m.id}. ${m.name} · ${m.target}z`, x, y, 10.8, i === S.mission ? "#fff3d6" : "#eaf6ff", "left", 600);
    S.buttons.push({ x: x - 5, y: y - 7, w: 278, h: 14, act: () => { S.mission = i; S.weather = m.weather; say(`Mission ${m.id}: ${m.name} — target ${m.target} zones, ${WEATHER[m.weather].name}.`); } });
  });
  // 120-stamp album strip
  panel(28, 548, 1224, 140);
  text(`RESCUE STAMP ALBUM — ${stampsEarned()} / 120 earned (96 zones + 24 island honours)`, 48, 572, 18, "#ffd166", "left", 900);
  STAMPS.forEach((st, i) => {
    const col = i % 40, row = Math.floor(i / 40);
    const x = 48 + col * 29.6, y = 592 + row * 30;
    const earned = i < stampsEarned();
    rr(x, y, 25, 25, 5);
    ctx.fillStyle = earned ? ["#58d977", "#ffd166", "#35b6e8"][i % 3] : "rgba(255,255,255,0.10)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    text(earned ? "✓" : String(i + 1), x + 12.5, y + 13, earned ? 13 : 8.5, earned ? "#08301c" : "#9fc6da", "center", 900);
  });
}
function drawTitle() {
  S.x = 0; S.y = 980; S.heading = -Math.PI / 2; S.alt = 95; S.tank = plane().tank * 0.8; S.dropping = true;
  if (S.doused.size === 0) for (let id = 1; id <= 40; id++) S.doused.add(id);
  drawSky(false); drawSea(false); drawIslands(false); drawZones();
  drawPlane(W / 2, 438, 0.78, 0.12, plane()); drawRainCurtain();
  panel(W / 2 - 470, 26, 940, 168, "rgba(8,28,42,0.78)");
  shadowText("EMBERWING", W / 2, 76, 74, "#ffd166", "center", 900);
  text("Scoop the Sea · Rain on the Fire · Green the Islands Again", W / 2, 128, 25, "#ffffff", "center", 800);
  text("11,520 sorties = 60 missions × 24 aircraft × 8 weathers · 96 fire zones · 36 faults × 3 decisions", W / 2, 164, 19, "#9fe8ff", "center", 800);
  MODES.forEach((m, i) => {
    const x = W / 2 - 450 + i * 308, y = 548;
    rr(x, y, 292, 96, 16); ctx.fillStyle = i === 0 ? "rgba(232,84,47,0.92)" : "rgba(8,28,42,0.85)"; ctx.fill();
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.5; ctx.stroke();
    text(m.name, x + 146, y + 28, 21, "#ffffff", "center", 900);
    text(["Douse 32 zones, save the villages","48 zones in storm wind — aim upwind","No clock. Green all 96 zones"][i], x + 146, y + 58, 13.5, "#ffe9d6", "center", 600);
    text(i === 0 ? "▶ START (Enter)" : `Press ${i + 1}`, x + 146, y + 80, 13, "#ffd166", "center", 800);
    S.buttons.push({ x, y, w: 292, h: 96, act: () => resetRun(i) });
  });
  panel(W / 2 - 450, 656, 900, 44);
  text("Arrows/WASD fly · Shift skim-scoop the sea · Space rain curtain · C cockpit · M atlas · H hangar", W / 2, 678, 16, "#ffffff", "center", 700);
}
function endStats(win) {
  const greenIslands = ISLANDS.filter((_, i) => islandGreen(i)).length;
  return [
    ["Zones doused", `${S.doused.size} / 96`], ["Islands fully green", `${greenIslands} / 12`],
    ["Rescue stamps", `${stampsEarned()} / 120`], ["Scoops / rain drops", `${S.scoops} / ${S.drops}`],
    ["Faults / decisions", `${S.faultsSeen} / ${S.decisions}`],
    ["Sortie", `${S.sortie.toLocaleString()} / ${SORTIES.toLocaleString()}`],
    ["Score", S.score.toLocaleString()],
    ["Medal", !win ? "—" : S.doused.size >= 96 ? "GOLD — Archipelago Saviour" : S.doused.size >= 48 ? "SILVER — Rainmaker" : S.doused.size >= 32 ? "BRONZE — Emberwing" : "—"],
  ];
}
function drawEndPanel(win, x, y, w, h, compact) {
  panel(x, y, w, h, win ? "rgba(10,64,38,0.96)" : "rgba(72,20,12,0.96)");
  ctx.strokeStyle = win ? "#58d977" : "#ff7b33"; ctx.lineWidth = 2.5; rr(x, y, w, h, 12); ctx.stroke();
  shadowText(win ? "🏆 ISLANDS GREEN AGAIN" : "🔥 FIRE TOOK THE VILLAGE", x + w / 2, y + 42, compact ? 27 : 38, win ? "#baffc9" : "#ffb59a", "center", 900);
  text(win ? "Rain fell where you aimed it. The archipelago breathes again."
           : "Smoke wins this time — scoop faster, aim upwind, rain again.",
       x + w / 2, y + 76, compact ? 14.5 : 18, "#ffffff", "center", 700);
  const rows = endStats(win);
  rows.forEach((r, i) => {
    const ry = y + 112 + i * (compact ? 27 : 32);
    text(r[0], x + 34, ry, compact ? 15 : 18, "#eaf6ff", "left", 700);
    text(r[1], x + w - 34, ry, compact ? 15 : 18, "#ffd166", "right", 900);
  });
  // 12-island ledger strip: green counts per island, numbers not adjectives
  const ly = y + 112 + rows.length * (compact ? 27 : 32) + 14;
  text("ISLAND LEDGER — zones green / 8", x + 34, ly, 12, "#8fc3dd", "left", 800);
  ISLANDS.forEach((isl, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const cx = x + 34 + col * ((w - 68) / 4), cy = ly + 24 + row * 34;
    const green = ZONES.filter((z) => z.island === i && S.doused.has(z.id)).length;
    text(isl.name.split(" ").slice(0, 2).join(" "), cx, cy, 11.5, "#ffffff", "left", 700);
    rr(cx, cy + 10, (w - 68) / 4 - 14, 7, 3); ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fill();
    if (green) { rr(cx, cy + 10, ((w - 68) / 4 - 14) * green / 8, 7, 3); ctx.fillStyle = green === 8 ? "#58d977" : "#ff9a3d"; ctx.fill(); }
    text(`${green}/8`, cx + (w - 68) / 4 - 14, cy, 11.5, green === 8 ? "#baffc9" : "#ffb59a", "right", 900);
  });
}
function drawEnd(win) {
  drawAtlas();
  ctx.fillStyle = win ? "rgba(8,60,34,0.55)" : "rgba(70,16,8,0.55)"; ctx.fillRect(0, 0, W, H);
  drawEndPanel(win, W / 2 - 440, 96, 880, 512, false);
  text("Enter — fly again · H — hangar & ledger · M — atlas · T — weather", W / 2, 640, 17, "#ffffff", "center", 800);
}
// Debrief board: the win and loss ledgers side by side over the atlas.
function drawDebrief() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0e3a56"); g.addColorStop(1, "#061e30");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(140,210,240,0.14)"; ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.moveTo(i * 74, 0); ctx.lineTo(i * 74, H); ctx.stroke(); }
  shadowText("EMBERWING DEBRIEF — every sortie ends one of two ways", W / 2, 34, 26, "#ffd166", "center", 900);
  const keep = { doused: S.doused, score: S.score, scoops: S.scoops, drops: S.drops, faultsSeen: S.faultsSeen, decisions: S.decisions };
  S.doused = new Set(Array.from({ length: 96 }, (_, i) => i + 1));
  S.score = 64200; S.scoops = 31; S.drops = 29; S.faultsSeen = 9; S.decisions = 9;
  drawEndPanel(true, 24, 62, 606, 596, true);
  S.doused = new Set(Array.from({ length: 14 }, (_, i) => i + 1));
  S.score = 5200; S.scoops = 5; S.drops = 4; S.faultsSeen = 3; S.decisions = 2;
  drawEndPanel(false, 650, 62, 606, 596, true);
  Object.assign(S, keep);
  text("Enter — fly again · 11,520 sorties = 60 missions × 24 aircraft × 8 weathers · 36 faults × 3 decisions · 12 runways", W / 2, 690, 16, "#ffffff", "center", 800);
}
function drawHelp() {
  drawFlight();
  panel(W / 2 - 420, 90, 840, 520, "rgba(8,28,42,0.94)");
  shadowText("HOW TO FLY EMBERWING", W / 2, 140, 34, "#ffd166", "center", 900);
  const lines = [
    "1. SCOOP — fly low (under 26 m) over open sea, hold Shift.",
    "   The belly tank fills as you skim; spray flies, speed drags.",
    "2. CLIMB — rise above 30 m and line up on a burning zone (Z1–Z96).",
    "3. RAIN — hold Space: rain lands ahead of you (forward throw +",
    "   wind drift). Watch the DROP reticle, release early, aim upwind.",
    "4. LAND — low + slow (under 32 m, under 150 kt) on any of the 12",
    "   island runways (09/27) to refuel and repair every fault.",
    "5. GREEN — douse the mode target before fire reaches a village.",
    "",
    "Arrows / WASD steer & climb · +/− throttle · mouse hold steers",
    "C cockpit · M archipelago atlas · H hangar, ledger & stamps",
    "P pause · 1/2/3 modes · Enter start/restart",
    "",
    "11,520 sorties: 60 missions × 24 aircraft × 8 weathers.",
    "96 zones, 36 landmarks, 120 stamps, 36 faults × 3 decisions.",
    "Tank weight is physics: full tank = higher stall, slower climb.",
  ];
  lines.forEach((l, i) => text(l, W / 2 - 360, 188 + i * 29, 18, "#eaf6ff", "left", 650));
}
// ---- input -----------------------------------------------------------------
function press(key) {
  initAudio();
  if (key === "Enter") {
    if (S.screen === "title") resetRun(0);
    else if (S.screen === "win" || S.screen === "loss") resetRun(S.mode);
  } else if (key === "7" || key === "8" || key === "9") decide(Number(key) - 7);
  else if (key === "t" || key === "T") { S.weather = (S.weather + 1) % 8; S.sortie = (S.mission * 24 + S.planeIdx) * 8 + S.weather + 1; say(`Weather: ${weather().name}, wind ${weather().wind} kt. Sortie ${S.sortie.toLocaleString()} / ${SORTIES.toLocaleString()}.`); }
  else if (key === "1" || key === "2" || key === "3") resetRun(Number(key) - 1);
  else if (key === "c" || key === "C") { if (S.screen === "flight") S.cockpit = !S.cockpit; }
  else if (key === "m" || key === "M") S.screen = S.screen === "atlas" ? "flight" : "atlas";
  else if (key === "h" || key === "H") S.screen = S.screen === "hangar" ? "flight" : "hangar";
  else if (key === "?") S.screen = S.screen === "help" ? "flight" : "help";
  else if (key === "p" || key === "P") S.paused = !S.paused;
  else if (key === "Escape") { if (["atlas", "hangar", "help"].includes(S.screen)) S.screen = "flight"; else S.paused = !S.paused; }
}
addEventListener("keydown", (e) => {
  if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
  if (!e.repeat) press(e.key);
  S.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true;
  if (e.key === "Shift") S.keys.Shift = true;
});
addEventListener("keyup", (e) => {
  S.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false;
  if (e.key === "Shift") S.keys.Shift = false;
});
function canvasPos(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
canvas.addEventListener("pointerdown", (e) => {
  initAudio(); const q = canvasPos(e); S.mouseX = q.x; S.mouseY = q.y; S.mouseDown = true;
  for (const b of S.buttons) if (q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h) { b.act(); break; }
});
canvas.addEventListener("pointermove", (e) => { const q = canvasPos(e); S.mouseX = q.x; S.mouseY = q.y; });
addEventListener("pointerup", () => { S.mouseDown = false; });

// ---- deterministic screenshot states ---------------------------------------
function setupShot() {
  if (!SHOT) return;
  const preGreen = (n) => { S.doused = new Set(); for (let id = 1; id <= n; id++) S.doused.add(id); };
  if (SHOT === "drop") {
    resetRun(0); preGreen(40); S.doused.add(65); S.doused.add(66); S.doused.add(72); // 43/96, Amber valley west half green
    S.weather = 1; // Trade Wind 14 kt: drift is visible in the DROP solution
    S.x = -160; S.y = 1180; S.heading = -Math.PI / 2 + 0.15; S.alt = 88; S.speed = 168; S.bank = 0.35; S.throttle = 0.78;
    S.tank = plane().tank * 0.66; S.dropping = true; S.keys[" "] = true; S.score = 18450; S.scoops = 6; S.drops = 5;
    S.faultsSeen = 2; S.decisions = 2; S.climbRate = 18; S.fuelKg = 4100;
    S.zoneWet.set(71, 0.42); S.zoneWet.set(67, 0.3); S.zoneWet.set(68, 0.18);
    S.popup = "ZONE 43/96 DOUSED ✓"; S.popupT = 99; S.messageT = 0; S.village = 86; S.timeLeft = 318;
    for (let i = 0; i < 130; i++) S.rain.push({ x: 612 + (rnd() - 0.5) * plane().dropWidth * 1.5, y: 528 + rnd() * 118, vy: 360, vx: 14, life: 9 });
  } else if (SHOT === "cockpit") {
    resetRun(1); S.doused = new Set(); for (let id = 9; id <= 35; id++) S.doused.add(id); S.weather = 6; S.cockpit = true;
    S.x = 0; S.y = -1250; S.heading = -Math.PI / 2; S.alt = 112; S.speed = 176; S.bank = 0.18;
    S.tank = plane().tank * 0.74; S.score = 12900; S.village = 79; S.timeLeft = 402; S.messageT = 0;
    S.faultsSeen = 4; S.decisions = 3; S.climbRate = 9; S.fuelKg = 2860;
    S.lastDecision = "Scoop probe bent → Hard skim to straighten";
    raiseFault(0); S.messageT = 0;
  } else if (SHOT === "atlas") {
    resetRun(0); preGreen(42); S.screen = "atlas"; S.score = 18450; S.x = 120; S.y = 900; S.heading = -0.9;
  } else if (SHOT === "hangar") {
    resetRun(0); preGreen(42); S.screen = "hangar"; S.score = 18450; S.planeIdx = 3; S.mission = 17;
  } else if (SHOT === "debrief") {
    resetRun(0); preGreen(42); S.screen = "debrief"; S.score = 18450;
  } else if (SHOT === "win") {
    resetRun(2); preGreen(96); S.screen = "win"; S.won = true; S.score = 64200; S.scoops = 31; S.drops = 29;
  } else if (SHOT === "loss") {
    resetRun(0); preGreen(14); S.screen = "loss"; S.lost = true; S.score = 5200; S.village = 0;
  } else if (SHOT === "title") { S.screen = "title"; }
  else if (SHOT === "help") { resetRun(0); S.screen = "help"; }
}
setupShot();

// ---- main loop -------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.buttons = [];
  if (!SHOT) update(dt); else { S.t += dt; updateParticles(dt * 0.25); }
  if (S.screen === "title") drawTitle();
  else if (S.screen === "atlas") drawAtlas();
  else if (S.screen === "hangar") drawHangar();
  else if (S.screen === "debrief") drawDebrief();
  else if (S.screen === "win") drawEnd(true);
  else if (S.screen === "loss") drawEnd(false);
  else if (S.screen === "help") drawHelp();
  else drawFlight();
  if (S.paused && S.screen === "flight") {
    panel(W / 2 - 190, H / 2 - 52, 380, 104, "rgba(8,28,42,0.92)");
    shadowText("PAUSED", W / 2, H / 2 - 14, 40, "#ffd166", "center", 900);
    text("P / Esc to resume · ? help", W / 2, H / 2 + 26, 16, "#ffffff", "center", 700);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug / bot surface for playtests (not used by normal play).
window.__emberwing = {
  state: S, counts: COUNTS, resetRun, decide, raiseFault, phys, dropSolution, landingCheck, runways: RUNWAYS,
  step(seconds) { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) update(1 / 60); return this.summary(); },
  summary() {
    return { screen: S.screen, doused: S.doused.size, tank: Math.round(S.tank), alt: Math.round(S.alt),
      speed: Math.round(S.speed), x: Math.round(S.x), y: Math.round(S.y), score: S.score,
      scoops: S.scoops, drops: S.drops, won: S.won, lost: S.lost, stamps: stampsEarned(),
      fault: S.fault ? S.fault.name : null, decisions: S.decisions,
      stallKt: phys().stallKt, grossT: Math.round(phys().grossKg / 100) / 10, sortie: S.sortie,
      landings: S.landings, fuelKg: Math.round(S.fuelKg), stallWarn: S.stallWarn,
      dropThrowM: Math.round(dropSolution(S, weather().wind).throwM) };
  },
};
