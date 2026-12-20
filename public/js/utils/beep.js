/**
 * The notification sound: ONE beep that lasts exactly one second, played at the moment a new notification arrives.
 * Browsers only allow sound after the person has touched the page once, so the audio engine is unlocked on the first tap / key press.
 */
let context = null;

export function unlockAudio() {
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume();
  } catch {
    context = null; // no audio support: notifications stay silent
  }
}

/** Installs the one-time unlock on the first user gesture. */
export function initAudioUnlock() {
  const events = ["pointerdown", "keydown", "touchstart"];
  const unlock = () => {
    unlockAudio();
    if (context && context.state === "running") events.forEach((e) => document.removeEventListener(e, unlock));
  };
  events.forEach((e) => document.addEventListener(e, unlock, { passive: true }));
}

export function beepOnce() {
  if (!context || context.state !== "running") return;
  const start = context.currentTime;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = 880;
  // 10 ms fade-in and fade-out (no clicking sound); the tone as a whole is exactly 1.000 s.
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.3, start + 0.01);
  volume.gain.setValueAtTime(0.3, start + 0.99);
  volume.gain.linearRampToValueAtTime(0, start + 1.0);
  oscillator.connect(volume).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + 1.0);
}
