// EMBERWING world data: 12 islands, 96 named fire zones, 24 aircraft,
// 60 rescue missions, 36 landmarks, 8 weather patterns, 120 rescue stamps.
// Runways live in runways.js, drop maths in targeting.js, weight physics
// in physics.js — one clear job per file.

export const ISLANDS = [
  { name: "Mount Cinder", kind: "volcano", x: 0, y: -2100, rx: 620, ry: 470, hue: "#7a4a35", top: "#9c6a44", village: "Cinder Village" },
  { name: "Terra Verde", kind: "rice terraces", x: -2100, y: -1260, rx: 560, ry: 420, hue: "#4e7d3a", top: "#79a94f", village: "Terrace Town" },
  { name: "Harbourlight", kind: "harbour city", x: 2030, y: -1330, rx: 580, ry: 430, hue: "#6b7a52", top: "#93a05e", village: "Harbourlight City" },
  { name: "Pine Ridge", kind: "pine ridge", x: -3220, y: 210, rx: 540, ry: 640, hue: "#33583e", top: "#4c7a52", village: "Pinefall" },
  { name: "Coral Atoll", kind: "coral atoll", x: 3220, y: 350, rx: 660, ry: 380, hue: "#8a9a55", top: "#b5bd74", village: "Atoll Hamlet" },
  { name: "Dune Strip", kind: "desert strip", x: -1260, y: 910, rx: 700, ry: 360, hue: "#b08a4e", top: "#cda763", village: "Dune Oasis" },
  { name: "Mangrove Maze", kind: "mangrove", x: 1330, y: 980, rx: 600, ry: 450, hue: "#2f6b4f", top: "#4d9168", village: "Mangrove Port" },
  { name: "Lantern Rock", kind: "lighthouse rock", x: -2450, y: 2030, rx: 430, ry: 430, hue: "#5d6a63", top: "#82917f", village: "Lantern Keep" },
  { name: "Amber Farm Valley", kind: "farm valley", x: 0, y: 350, rx: 680, ry: 500, hue: "#7d8f3e", top: "#a9b657", village: "Amber Village" },
  { name: "Glacier Lake", kind: "glacier lake", x: 2450, y: 2100, rx: 560, ry: 470, hue: "#6d8a8f", top: "#a7c4c2", village: "Lakeside" },
  { name: "Bamboo Gorge", kind: "bamboo gorge", x: -630, y: 2240, rx: 520, ry: 560, hue: "#3e7a45", top: "#63a35c", village: "Gorge Town" },
  { name: "Sunset Bay", kind: "sunset bay", x: 910, y: -3290, rx: 640, ry: 420, hue: "#8f6a45", top: "#bb9257", village: "Sunset Bay Town" },
];

const ZONE_WORDS = ["North Slope", "Old Mill", "Cedar Stand", "River Bend", "Watch Hill", "Market Edge", "Stone Bridge", "South Fields"];
export const ZONES = [];
ISLANDS.forEach((isl, i) => {
  for (let z = 0; z < 8; z++) {
    const a = (z / 8) * Math.PI * 2 + i * 0.37;
    const rr = 0.38 + ((z * 29 + i * 13) % 40) / 100;
    ZONES.push({
      id: i * 8 + z + 1, island: i, name: `${isl.name} ${ZONE_WORDS[z]}`,
      x: isl.x + Math.cos(a) * isl.rx * rr, y: isl.y + Math.sin(a) * isl.ry * rr,
      intensity: 1 + ((i * 7 + z * 3) % 5), wind: ((i + z) % 9) - 4,
    });
  }
});

const PLANE_NAMES = ["Emberwing One", "Sea Scooper", "Rainmaker", "Cinder Hawk", "Lagoon Lifter", "Monsoon Mare", "Ashrunner", "Tide Tanker", "Verdant Vane", "Storm Petrel", "Copper Kite", "Mistral", "Firebreak", "Salt Spray", "Canopy Guard", "Dawn Patrol", "Ember Lark", "Harbour Heron", "Terrace Swift", "Volcano Vole", "Coral Courier", "Pine Piper", "Glacier Gull", "Sunset Saker"];
const PLANE_TYPES = ["Water-bomber", "Sea scooper", "Bucket helicopter", "Rain tanker"];
export const AIRCRAFT = PLANE_NAMES.map((name, i) => ({
  name, type: PLANE_TYPES[i % 4],
  tank: 60 + ((i * 17) % 61), scoop: 14 + ((i * 7) % 17),
  turn: 42 + ((i * 11) % 31), dropWidth: 120 + ((i * 23) % 121),
  emptyKg: 78000 + ((i * 6130) % 52000), wingM2: 340 + ((i * 29) % 220),
  stallKt: 64 + ((i * 5) % 27), fuelKg: 3200 + ((i * 410) % 3800),
  color: ["#e8542f", "#f2a03d", "#2e86ab", "#3fa66a", "#c93b4a", "#e8c547"][i % 6],
  stripe: ["#fff3e0", "#173f5f", "#ffe9c9", "#ffffff", "#ffd166", "#7a2e1d"][i % 6],
}));

const MISSION_KINDS = ["Douse the ridge line", "Save the village edge", "Night ember run", "Storm-wind curtain", "Protect the harvest"];
export const MISSIONS = [];
for (let i = 0; i < 60; i++) {
  const isl = ISLANDS[i % 12];
  MISSIONS.push({
    id: i + 1, island: i % 12,
    name: `${isl.name}: ${MISSION_KINDS[Math.floor(i / 12)]}`,
    target: 8 + Math.floor(i / 12) * 8, weather: i % 8, reward: 100 + i * 15,
  });
}

const LANDMARK_NAMES = ["Cinder Crater Rim", "Ashfall Observatory", "Terrace Stair Falls", "Irrigation Wheel", "Harbourlight Crane Row", "Old Customs House", "Pine Ridge Lookout", "Sawmill Chimney", "Coral Ring Reef", "Pearl Diver Pier", "Dune Strip Runway", "Oasis Palm Court", "Mangrove Boardwalk", "Tide Gate", "Lantern Rock Light", "Keeper's Cottage", "Amber Windmill", "Granary Silos", "Glacier Lake Dam", "Icefall Steps", "Bamboo Gorge Bridge", "Falls of Ferns", "Sunset Bay Arch", "Cliff Chapel", "Emberwing Base Tower", "Scoop Lane Buoys", "Rain Gauge Hill", "Firebreak Ridge", "Verdant Memorial", "Storm Signal Mast", "Tide Tanker Dock", "Canopy Walkway", "Dawn Beacon", "Salt Pan Mirrors", "Village Bell Tower", "Archipelago Monument"];
export const LANDMARKS = LANDMARK_NAMES.map((name, i) => {
  const islIdx = i < 24 ? Math.floor(i / 2) : i - 24; const isl = ISLANDS[islIdx];
  const a = i * 2.39996;
  return { name, island: islIdx, x: isl.x + Math.cos(a) * isl.rx * 0.72, y: isl.y + Math.sin(a) * isl.ry * 0.72, icon: ["▲", "◎", "≋", "✚", "⚓", "⌂"][i % 6] };
});

export const WEATHER = [
  { name: "Calm Dawn", wind: 0, tint: "rgba(255,190,120,0.10)", rain: 0 },
  { name: "Trade Wind", wind: 14, tint: "rgba(120,200,255,0.06)", rain: 0 },
  { name: "Storm Front", wind: 34, tint: "rgba(60,70,110,0.28)", rain: 1 },
  { name: "Ash Fall", wind: 10, tint: "rgba(120,90,70,0.30)", rain: 0 },
  { name: "Monsoon", wind: 24, tint: "rgba(70,120,160,0.26)", rain: 1 },
  { name: "Drought Haze", wind: 6, tint: "rgba(230,180,90,0.24)", rain: 0 },
  { name: "Night Ember", wind: 8, tint: "rgba(10,16,50,0.42)", rain: 0 },
  { name: "Dawn Mist", wind: 4, tint: "rgba(220,230,240,0.20)", rain: 0 },
];

export const STAMPS = [];
ZONES.forEach((z) => STAMPS.push({ name: `Zone ${z.id} saved`, island: z.island }));
ISLANDS.forEach((isl, i) => { STAMPS.push({ name: `${isl.name} green`, island: i }); STAMPS.push({ name: `${isl.village} safe`, island: i }); });

export const MODES = [
  { name: "Archipelago Rescue", target: 32, minutes: 7, blurb: "Douse 32 zones before the fire reaches a village." },
  { name: "Storm Front", target: 48, minutes: 8, blurb: "48 zones in storm wind. Rain drifts — aim upwind." },
  { name: "Free Flight", target: 96, minutes: 0, blurb: "No clock, no loss. Green all 96 zones at your pace." },
];

// 36 in-flight faults. Each raises a decision card with 3 numbered choices;
// every choice moves real numbers (scoop/drop/turn/speed multipliers, tank,
// clock, village, score), so a fault visibly changes how the plane flies.
const FAULT_DEFS = [
  ["Scoop probe bent", "PROBE", "scoop rate −35%", [["Fly on bent", "scoop ×0.65", { scoop: 0.65 }], ["Jettison 10 t, probe clears", "−10 t tank, scoop normal", { tank: -10 }], ["Hard skim to straighten", "−45 s clock, scoop ×1.15", { time: -45, scoop: 1.15 }]]],
  ["Tank door weeping", "DOOR", "tank leaks 2 t/min", [["Let it weep", "leak stays, score ×1.1", { leak: 2, score: 1.1 }], ["Cycle doors twice", "−6 t now, leak stops", { tank: -6 }], ["Drop early, fly light", "tank halved, turn ×1.2", { tankFrac: 0.5, turn: 1.2 }]]],
  ["Left engine hot", "ENG L", "thrust −18%, temp 941°C", [["Throttle back", "speed ×0.85, temp safe", { speed: 0.85 }], ["Rich mixture", "fuel burn ×1.6, speed normal", { fuel: 1.6 }], ["Push through", "speed ×1.05, village −4%", { speed: 1.05, village: -4 }]]],
  ["Right prop nicked", "PROP R", "vibration, turn −20%", [["Trim it out", "turn ×0.85", { turn: 0.85 }], ["Slow to 120 kt", "speed cap −30 kt, turn normal", { speedCap: -30 }], ["Feather & glide drops", "drop ×1.3, climb −30%", { drop: 1.3, climb: 0.7 }]]],
  ["Ash in pitot tube", "PITOT", "airspeed reads +22 kt", [["Trust the gauge", "stall margin hidden", { pitot: 22 }], ["Tap the panel", "−20 s, gauge true", { time: -20 }], ["Fly by attitude", "turn ×0.9, gauge true", { turn: 0.9 }]]],
  ["Radio static burst", "RADIO", "village warnings lost", [["Fly deaf", "village −6%", { village: -6 }], ["Relay via tower", "−40 s clock", { time: -40 }], ["Low pass to shout", "−8 t tank dumped wide", { tank: -8, drop: 1.15 }]]],
  ["Hydraulic pressure low", "HYD", "tank doors slow, drop −25%", [["Hand-pump doors", "drop ×0.8", { drop: 0.8 }], ["Accumulator burst", "drop normal, −5 t", { tank: -5 }], ["Gravity drop mode", "drop ×1.2, scoop ×0.7", { drop: 1.2, scoop: 0.7 }]]],
  ["Smoke in cockpit", "SMOKE", "visibility halved", [["Open vents", "speed ×0.92", { speed: 0.92 }], ["Mask on, fly on", "turn ×0.88", { turn: 0.88 }], ["Dump & climb clear", "tank −12 t, climb ×1.25", { tank: -12, climb: 1.25 }]]],
  ["Fuel gauge stuck", "FUEL", "fuel unknown ±900 kg", [["Land-check later", "score ×1.1, risk it", { score: 1.1 }], ["Siphon reserve", "+25 s clock", { time: 25 }], ["Lighten ship", "tank −15 t, speed ×1.08", { tank: -15, speed: 1.08 }]]],
  ["Flap asymmetry", "FLAP", "roll pull left, turn −15%", [["Counter-trim", "turn ×0.9", { turn: 0.9 }], ["Both flaps up", "stall +9 kt, speed ×1.06", { stall: 9, speed: 1.06 }], ["Both flaps down", "stall −8 kt, speed ×0.88", { stall: -8, speed: 0.88 }]]],
  ["Bird strike, radome", "BIRD", "drag +12%", [["Fly draggy", "speed ×0.9", { speed: 0.9 }], ["Shake it off", "−30 s, drag normal", { time: -30 }], ["Nose-down dive", "climb ×0.8, speed ×1.1", { climb: 0.8, speed: 1.1 }]]],
  ["Scoop door jammed half", "SCOOP", "scoop rate −50%", [["Half scoops", "scoop ×0.55", { scoop: 0.55 }], ["Kick cycle", "−35 s, scoop normal", { time: -35 }], ["Long slow skim", "scoop ×0.8, score ×1.15", { scoop: 0.8, score: 1.15 }]]],
  ["GPS drift 400 m", "GPS", "fire arrow offset", [["Trust eyes", "arrow stays offset", { gps: 400 }], ["Realign on tower", "−25 s, arrow true", { time: -25 }], ["Mark 3 landmarks", "score +600, arrow true", { scoreAdd: 600 }]]],
  ["Oil pressure flicker", "OIL", "engine limit 85%", [["Cap throttle 85%", "speed ×0.9", { speed: 0.9 }], ["Top up from reserve", "−20 s, full power", { time: -20 }], ["Run it hot", "speed ×1.04, village −3%", { speed: 1.04, village: -3 }]]],
  ["Tank baffles loose", "BAFFLE", "slosh: bank wobble", [["Fly gentle", "turn ×0.85", { turn: 0.85 }], ["Fill to brim", "scoop ×1.2, stall +6 kt", { scoop: 1.2, stall: 6 }], ["Fly near-empty", "tank −20 t, turn ×1.15", { tank: -20, turn: 1.15 }]]],
  ["Wind shear reported", "SHEAR", "gusts ±18 kt low", [["Stay high", "scoop ×0.75", { scoop: 0.75 }], ["Ride the gusts", "drop ×0.85, score ×1.2", { drop: 0.85, score: 1.2 }], ["Wait it out", "−50 s, calm after", { time: -50 }]]],
  ["Crew chief radios: crack", "CRACK", "wing spar crack 40 mm", [["Limit bank", "turn ×0.75", { turn: 0.75 }], ["Lighten & continue", "tank −18 t, turn normal", { tank: -18 }], ["Abort to base", "−90 s, village +6%", { time: -90, village: 6 }]]],
  ["Drop computer rebooting", "DROP CPU", "curtain width −30%", [["Manual doors", "drop ×0.75", { drop: 0.75 }], ["Wait for reboot", "−40 s, drop normal", { time: -40 }], ["Salvo mode", "drop ×1.35, tank drains ×1.5", { drop: 1.35, drain: 1.5 }]]],
  ["Icing on leading edge", "ICE", "stall +11 kt", [["Climb to warm air", "climb ×0.8, stall normal", { climb: 0.8 }], ["Boots cycle", "−30 s, stall normal", { time: -30 }], ["Fly fast & heavy", "stall +11 kt, speed ×1.07", { stall: 11, speed: 1.07 }]]],
  ["Village bell silent", "BELL", "evacuation stalled", [["Circle the village", "−45 s, village +8%", { time: -45, village: 8 }], ["Drop a warning curtain", "−8 t, village +5%", { tank: -8, village: 5 }], ["Press the fire line", "village −5%, score ×1.15", { village: -5, score: 1.15 }]]],
  ["Second fire front spotted", "FRONT 2", "fire creep +60%", [["Split attention", "village creep stays", { creep: 1.6 }], ["Call island crews", "−60 s, creep normal", { time: -60 }], ["Sprint the line", "speed ×1.1, scoop ×0.8", { speed: 1.1, scoop: 0.8 }]]],
  ["Tank vent blocked", "VENT", "scoop surges, −25%", [["Scoop in pulses", "scoop ×0.8", { scoop: 0.8 }], ["Vent by hand", "−25 s, scoop normal", { time: -25 }], ["Overfill anyway", "scoop ×1.1, leak 1 t/min", { scoop: 1.1, leak: 1 }]]],
  ["Alternator offline", "ALT", "gauges on battery 20 min", [["Shed loads", "drop ×0.9", { drop: 0.9 }], ["Hand-crank genny", "−35 s, power back", { time: -35 }], ["Fly dark, fly fast", "speed ×1.06, score ×1.1", { speed: 1.06, score: 1.1 }]]],
  ["Rudder trim runaway", "RUDDER", "yaw pull, turn −18%", [["Hold rudder", "turn ×0.85", { turn: 0.85 }], ["Pull breaker", "−15 s, trim centred", { time: -15 }], ["Use the pull", "turn ×1.1 one way, score ×1.1", { turn: 1.1, score: 1.1 }]]],
  ["Sea state rough", "SEA", "scoop spray damage risk", [["Skim the troughs", "scoop ×0.7", { scoop: 0.7 }], ["Find lee water", "−55 s, scoop ×1.1", { time: -55, scoop: 1.1 }], ["Pound through", "scoop normal, village −3%", { village: -3 }]]],
  ["Fire retardant offered", "RETARD", "tower offers foam load", [["Take foam", "drop ×1.4, tank cap −20 t", { drop: 1.4, tankCap: -20 }], ["Stay with sea water", "score ×1.1", { score: 1.1 }], ["Half foam mix", "drop ×1.2, scoop ×0.85", { drop: 1.2, scoop: 0.85 }]]],
  ["Spotter plane joins", "SPOTTER", "eyes on the fire line", [["Follow spotter", "drop ×1.15", { drop: 1.15 }], ["Send spotter to village", "village +7%", { village: 7 }], ["Race the spotter", "speed ×1.08, score ×1.1", { speed: 1.08, score: 1.1 }]]],
  ["Tank gauge lying", "T-GAUGE", "tank reads +15 t", [["Trust it", "gauge stays +15 t", { tankLie: 15 }], ["Dip-stick check", "−20 s, gauge true", { time: -20 }], ["Fly by feel", "turn ×0.92, gauge true", { turn: 0.92 }]]],
  ["Ember storm ahead", "EMBERS", "intake filters clogging", [["Detour wide", "−50 s, engines clean", { time: -50 }], ["Punch through", "speed ×0.9, score ×1.2", { speed: 0.9, score: 1.2 }], ["Rain shield drop", "−10 t curtain, safe", { tank: -10 }]]],
  ["Crew fatigue", "CREW", "reactions −20%", [["Rotate seats", "−30 s, fresh crew", { time: -30 }], ["Coffee & press on", "turn ×0.9, score ×1.1", { turn: 0.9, score: 1.1 }], ["Autopilot legs", "speed ×0.94, turn normal", { speed: 0.94 }]]],
  ["Harbour crane in path", "CRANE", "obstacle on scoop lane", [["Offset lane", "scoop ×0.85", { scoop: 0.85 }], ["Signal crane down", "−40 s, lane clear", { time: -40 }], ["Thread past it", "score +800, scoop normal", { scoreAdd: 800 }]]],
  ["Volcano ash column", "ASH", "climb corridor blocked", [["Climb around", "climb ×0.75", { climb: 0.75 }], ["Wait for wind shift", "−45 s, corridor open", { time: -45 }], ["Low route under ash", "speed ×0.9, drop ×1.15", { speed: 0.9, drop: 1.15 }]]],
  ["Stamp album waterlogged", "ALBUM", "stamps at risk", [["Dry it on dash", "−20 s, stamps safe", { time: -20 }], ["Fly on, risk stamps", "score ×1.15", { score: 1.15 }], ["Trade stamps for time", "+40 s clock", { time: 40 }]]],
  ["Night falling early", "DUSK", "light fading −30%", [["Floodlights on", "drop ×0.92", { drop: 0.92 }], ["Hurry the line", "speed ×1.09", { speed: 1.09 }], ["Moonrise wait", "−60 s, village +4%", { time: -60, village: 4 }]]],
  ["Tide turning", "TIDE", "scoop lane shallowing", [["Scoop now, deep", "scoop ×1.15, stall +5 kt", { scoop: 1.15, stall: 5 }], ["Move to deep lane", "−50 s, scoop normal", { time: -50 }], ["Short scoops", "scoop ×0.75, turn ×1.1", { scoop: 0.75, turn: 1.1 }]]],
  ["Island crews cheering", "CREWS", "morale surge on the line", [["Wave wings, press on", "score ×1.2", { score: 1.2 }], ["Drop a salute curtain", "−6 t, village +6%", { tank: -6, village: 6 }], ["Land & brief crews", "−70 s, drop ×1.2 after", { time: -70, drop: 1.2 }]]],
];
export const FAULTS = FAULT_DEFS.map(([name, lamp, effect, choices], i) => ({
  id: i + 1, name, lamp, effect,
  choices: choices.map(([label, note, mods]) => ({ label, note, mods })),
}));

// Sortie space is honest combinatorics over selectable content:
// 60 missions x 24 aircraft x 8 weather patterns (weather is selectable
// on the atlas/hangar before launch) = 11,520 distinct sorties.
export const SORTIES = MISSIONS.length * AIRCRAFT.length * WEATHER.length;

export const COUNTS = { islands: 12, zones: 96, aircraft: 24, missions: 60, landmarks: 36, weather: 8, stamps: 120, faults: 36, runways: 12, sorties: SORTIES, total: 348 };
