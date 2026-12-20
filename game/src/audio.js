// Tiny WebAudio synth: engine hum, scoop splash, rain hiss, douse chime.
let ctx = null, engine = null, rainGain = null;
export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = 62;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 320;
    engine = ctx.createGain(); engine.gain.value = 0.0;
    osc.connect(f).connect(engine).connect(ctx.destination); osc.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const rf = ctx.createBiquadFilter(); rf.type = "bandpass"; rf.frequency.value = 1800;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    src.connect(rf).connect(rainGain).connect(ctx.destination); src.start();
  } catch (e) { ctx = null; }
}
export function setEngine(throttle, flying) {
  if (!ctx || !engine) return;
  engine.gain.value = flying ? 0.018 + throttle * 0.03 : 0;
}
export function setRain(on) { if (ctx && rainGain) rainGain.gain.value = on ? 0.05 : 0; }
export function chime(good) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine"; o.frequency.value = good ? 880 : 220;
  g.gain.setValueAtTime(0.08, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.4);
}
