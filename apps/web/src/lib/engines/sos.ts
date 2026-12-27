/**
 * Local emergency alarm: a loud, recognisable two-tone siren played with Web Audio
 * (no network needed) plus a vibration pattern where supported.
 */
let ctx: AudioContext | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

export function startSosAlarm() {
  stopSosAlarm();
  try {
    ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    gain.gain.value = 0.25;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    let high = false;
    timer = setInterval(() => {
      high = !high;
      osc.frequency.setValueAtTime(high ? 960 : 640, ctx!.currentTime);
    }, 450);
    navigator.vibrate?.([400, 200, 400, 200, 400]);
  } catch {
    /* audio blocked: the on-screen alert still shows */
  }
}

export function stopSosAlarm() {
  if (timer) clearInterval(timer);
  timer = null;
  if (ctx) void ctx.close().catch(() => {});
  ctx = null;
  navigator.vibrate?.(0);
}
