// EMBERWING world data: 12 islands, 96 named fire zones, 24 aircraft,
// 60 rescue missions, 36 landmarks, 8 weather patterns, 120 rescue stamps.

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

export const COUNTS = { islands: 12, zones: 96, aircraft: 24, missions: 60, landmarks: 36, weather: 8, stamps: 120, total: 336 };
