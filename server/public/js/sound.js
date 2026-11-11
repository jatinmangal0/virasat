// Virasat's sound: for now only the background music, one looping file set in audio-settings.js. The old sound
// effects (footsteps, whoosh, paper, ding...) were taken out on request; their names stay below as silent stand-ins,
// so the pages that call them need no change and new sounds can be dropped back in here later.
// Browsers allow sound only after the visitor clicks or taps, so nothing plays (and the music is not even downloaded)
// until unlock() is called from the first click. The music pauses while a video with sound plays (the city films)
// and while the tab is hidden, and comes back afterwards.
import { MUSIC_URL, MUSIC_VOLUME } from './audio-settings.js';

export function makeSound(isOn) {
  let ctx, gain, music, unlocked = false, tried = false;
  const playingVideos = new Set();
  const quiet = () => {
    for (const v of playingVideos) if (!v.isConnected || v.paused || v.muted) playingVideos.delete(v);
    return document.hidden || playingVideos.size > 0;
  };
  const ready = () => unlocked && isOn() && !!MUSIC_URL;

  // Through Web Audio when we can, so the volume can be set on iPhones too (Safari ignores audio.volume),
  // and so it can fade in and out instead of starting or stopping with a click.
  function make() {
    const a = new Audio();
    a.loop = true; a.preload = 'auto';
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      gain = ctx.createGain();
      gain.gain.value = 0;
      if (new URL(MUSIC_URL, location.href).origin !== location.origin) a.crossOrigin = 'anonymous';
      ctx.createMediaElementSource(a).connect(gain).connect(ctx.destination);
    } catch { ctx = gain = null; a.volume = MUSIC_VOLUME; }
    a.src = MUSIC_URL;
    return a;
  }
  function fade(to, then) {
    if (!gain) { then?.(); return; }
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(to, t, 0.4);
    if (then) setTimeout(then, 1200);
  }
  function start() {
    if (!ready() || quiet()) return;
    if (!music && !tried) { tried = true; music = make(); }
    ctx?.resume?.();
    music?.play().then(() => fade(MUSIC_VOLUME)).catch(() => {});
  }
  function stop() {
    if (!music || music.paused) return;
    fade(0, () => { if (!ready() || quiet()) music.pause(); });
  }
  const sync = () => (ready() && !quiet() ? start() : stop());

  // The first click or tap anywhere: browsers now let the page make sound.
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    start();
  }

  document.addEventListener('visibilitychange', sync);
  // Any <video> with its sound on (e.g. the Udaipur film's "Keep watching") pauses the music until it stops.
  document.addEventListener('play', (e) => { if (e.target.tagName === 'VIDEO' && !e.target.muted) { playingVideos.add(e.target); sync(); } }, true);
  document.addEventListener('volumechange', (e) => {
    const v = e.target;
    if (v.tagName !== 'VIDEO') return;
    if (!v.muted && !v.paused) playingVideos.add(v); else playingVideos.delete(v);
    sync();
  }, true);
  for (const ev of ['pause', 'ended', 'emptied']) {
    document.addEventListener(ev, (e) => { if (playingVideos.delete(e.target)) sync(); }, true);
  }

  const silent = () => {};
  return {
    unlock, update: sync,
    footstep: silent, whoosh: silent, paper: silent, thunk: silent, tap: silent,
    crack: silent, toot: silent, ding: silent, buzz: silent,
  };
}
