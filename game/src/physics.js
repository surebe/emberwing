// Tank-weight flight physics: gross weight (empty aircraft + belly water)
// drives stall speed, climb rate, wing loading and turn rate. A full tank
// is heavy — stall rises, climb dies, turns widen — so every scoop is a
// throttle-and-weight decision, not just a refill.
export function flightPhysics(plane, tankT, mods) {
  const grossKg = plane.emptyKg + tankT * 1000;
  const load = grossKg / plane.emptyKg;
  const stallKt = Math.round(plane.stallKt * Math.sqrt(load)) + mods.stall;
  const climbMs = 13.5 * Math.pow(1 / load, 1.35) * mods.climb;
  const wingLoad = Math.round(grossKg / plane.wingM2);
  const turnDeg = Math.round(plane.turn / load * mods.turn);
  return { grossKg, load, stallKt, climbMs, wingLoad, turnDeg };
}
export function stallMarginKt(speedKt, stallKt) {
  return Math.round(speedKt - stallKt);
}
export function isNearStall(speedKt, stallKt) {
  return speedKt < stallKt + 12; // warning band above the stall itself
}
