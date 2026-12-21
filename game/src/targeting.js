// Drop targeting: where the rain curtain actually lands. Fall time comes
// from altitude, forward throw from airspeed, sideways drift from wind —
// the same solution drives the dousing logic, the ground reticle and the
// autopilot, so what the reticle shows is where the water falls.
export function fallTimeSeconds(altM) {
  return Math.sqrt(2 * Math.max(0, altM) / 9.81);
}
export function windDriftM(windKt, altM) {
  // Wind pushes the falling curtain east while it falls (drag factor 0.8).
  return windKt * 0.514 * fallTimeSeconds(altM) * 0.8;
}
export function forwardThrowM(speedKt, altM) {
  // Rain leaves with the plane's speed, then drag bleeds it (factor 0.58):
  // release early — the curtain lands well ahead of the belly tank.
  return speedKt * 0.514 * fallTimeSeconds(altM) * 0.58;
}
export function dropSolution(state, windKt) {
  const fallS = fallTimeSeconds(state.alt);
  const throwM = forwardThrowM(state.speed, state.alt);
  const driftM = windDriftM(windKt, state.alt);
  return {
    fallS, throwM, driftM,
    x: state.x + Math.cos(state.heading) * throwM + driftM,
    y: state.y + Math.sin(state.heading) * throwM,
  };
}
export function releasePointFor(zone, state, windKt) {
  // Inverse of dropSolution: where the plane must be for rain to land
  // exactly on a zone at the current altitude, speed and wind.
  const sol = dropSolution({ ...state, x: 0, y: 0 }, windKt);
  return { x: zone.x - sol.x, y: zone.y - sol.y, throwM: sol.throwM, driftM: sol.driftM };
}
export function targetRingRadiusM(dropWidthM) {
  return dropWidthM + 46; // ring matches the dousing radius exactly
}
