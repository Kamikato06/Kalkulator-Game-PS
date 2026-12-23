// Touch gestures for the tutorial video: tap to play or pause, double-tap a side to skip, and hold
// to play at double speed.

import { element } from "../shared/dom.js";

const SKIP_SECONDS = 5;
const DOUBLE_TAP_MS = 300;
const HOLD_MS = 350;
const HOLD_TOLERANCE_PX = 18;
const HINT_MS = 650;
const CONTROLS = ".vjs-control-bar, .vjs-big-play-button, .vjs-modal-dialog";

export function initTutorialPlayer() {
  // video.js comes from a CDN. Without it, the browser's own player still works.
  if (!window.videojs) return;

  const player = window.videojs("tutorVideo", {
    fluid: true,
    userActions: { click: false, doubleClick: false },
    // The same as the gestures, for visitors who use a mouse or keyboard.
    playbackRates: [1, 1.5, 2],
    controlBar: { skipButtons: { forward: SKIP_SECONDS, backward: SKIP_SECONDS } }
  });
  player.ready(() => {
    player.el().append(element("div", "vjs-tutor-title", "Tutorial Menggunakan Web"));
    addGestures(player);
  });
}

function addGestures(player) {
  const surface = player.el();
  const hint = createHint(surface);
  let pressStart = null;
  let holdTimer;
  let normalRate = null; // Set while the visitor holds to speed up.
  let tapTimer;
  let lastTap = { time: 0, side: null };

  const isGesture = (event) => !event.target.closest(CONTROLS) && event.button === 0;

  function startHold() {
    clearTimeout(tapTimer);
    normalRate = player.playbackRate();
    player.playbackRate(2);
    hint.show("2x Kecepatan", "top");
  }

  /** Returns whether the visitor was holding. */
  function endHold() {
    clearTimeout(holdTimer);
    pressStart = null;
    if (normalRate === null) return false;
    player.playbackRate(normalRate);
    normalRate = null;
    hint.hide();
    return true;
  }

  function skip(side) {
    const seconds = side === "right" ? SKIP_SECONDS : -SKIP_SECONDS;
    const end = player.duration() || Infinity;
    player.currentTime(Math.min(end, Math.max(0, player.currentTime() + seconds)));
    hint.flash(side === "right" ? "+5 detik" : "−5 detik", side);
  }

  function tap(side) {
    const now = Date.now();
    const isDoubleTap = now - lastTap.time < DOUBLE_TAP_MS && lastTap.side === side;
    lastTap = { time: now, side };
    clearTimeout(tapTimer);

    if (isDoubleTap) {
      skip(side);
    } else {
      tapTimer = setTimeout(() => (player.paused() ? player.play() : player.pause()), DOUBLE_TAP_MS);
    }
  }

  surface.addEventListener("pointerdown", (event) => {
    if (!isGesture(event)) return;
    pressStart = { x: event.clientX, y: event.clientY };
    holdTimer = setTimeout(startHold, HOLD_MS);
  });
  surface.addEventListener("pointermove", (event) => {
    if (!pressStart) return;
    const distance = Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y);
    if (distance > HOLD_TOLERANCE_PX) clearTimeout(holdTimer);
  });
  surface.addEventListener("pointerup", (event) => {
    if (!isGesture(event) || endHold()) return;
    const { left, width } = surface.getBoundingClientRect();
    tap(event.clientX < left + width / 2 ? "left" : "right");
  });
  surface.addEventListener("pointercancel", endHold);
  surface.addEventListener("pointerleave", endHold);
  surface.addEventListener("contextmenu", (event) => {
    if (!event.target.closest(CONTROLS)) event.preventDefault();
  });
}

function createHint(surface) {
  const hint = element("div", "vjs-gesture-hud");
  let timer;
  surface.append(hint);

  const hide = () => hint.classList.remove("show");
  const show = (text, position) => {
    clearTimeout(timer);
    hint.textContent = text;
    hint.className = `vjs-gesture-hud pos-${position} show`;
  };
  const flash = (text, position) => {
    show(text, position);
    timer = setTimeout(hide, HINT_MS);
  };
  return { show, hide, flash };
}
