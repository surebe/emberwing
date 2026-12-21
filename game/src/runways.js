// Island runways: one east-west strip per island (12 total), numbered
// 09 from the west threshold and 27 from the east. Landing low and slow
// on a strip refuels the plane and repairs every fault modifier — the
// fuel/damage decision that balances scoop-and-rain sorties.
import { ISLANDS } from "./data.js";

export const RUNWAYS = ISLANDS.map((isl, i) => ({
  id: i + 1, island: i, islandName: isl.name,
  name: `RWY 09 ${isl.name.split(" ")[0]}`,
  cx: isl.x - isl.rx * 0.18, cy: isl.y + isl.ry * 0.6,
  lengthM: Math.round(isl.rx * 0.78), widthM: 84,
  westNumber: "09", eastNumber: "27",
}));
export function runwayCorners(rwy) {
  const hl = rwy.lengthM / 2, hw = rwy.widthM / 2;
  return [
    { x: rwy.cx - hl, y: rwy.cy - hw }, { x: rwy.cx + hl, y: rwy.cy - hw },
    { x: rwy.cx + hl, y: rwy.cy + hw }, { x: rwy.cx - hl, y: rwy.cy + hw },
  ];
}
export function nearestRunway(x, y) {
  let best = null, bd = Infinity;
  for (const rwy of RUNWAYS) {
    const d = Math.hypot(rwy.cx - x, rwy.cy - y);
    if (d < bd) { bd = d; best = rwy; }
  }
  return { runway: best, distM: Math.round(bd) };
}
export function headingAlignedWithRunway(heading) {
  // Strip axis is east-west: aligned flying east (0) or west (pi), +-35 deg.
  const a = Math.abs(Math.atan2(Math.sin(heading), Math.cos(heading)));
  return a < 0.61 || Math.PI - a < 0.61;
}
export function landingCheck(state) {
  const { runway, distM } = nearestRunway(state.x, state.y);
  const overStrip = Math.abs(state.x - runway.cx) <= runway.lengthM / 2 &&
    Math.abs(state.y - runway.cy) <= runway.widthM / 2;
  const aligned = headingAlignedWithRunway(state.heading);
  const lowSlow = state.alt <= 32 && state.speed <= 150;
  return {
    runway, distM, overStrip, aligned, lowSlow,
    canLand: overStrip && aligned && lowSlow,
    tooFast: overStrip && aligned && state.alt <= 32 && state.speed > 150,
  };
}
