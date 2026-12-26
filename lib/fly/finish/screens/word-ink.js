import { useEffect } from 'react';
import { GRID_H, GRID_W, Grid } from './hud-luma.js';

/**
 * Which ink the words on a picture have: paint with a dark edge, or, on a bright sky, dark as if printed there (ui.css,
 * data-ink). A group turns as one, and not for a moment's cloud. Nothing is laid behind the words: a shade shows as dirt.
 */
const WORDS = '.sk-brand, .sk-name, .sk-facts > *, .sk-choice > b, .sk-word, .sk-title-boot, .sk-row, .sk-note:not(:empty), .sk-controls, .sk-saves, .sk-hints > *, .sk-credit summary';
/** Words that turn together. "Fly now" stands apart: the cloud behind it must not choose for the lines on the sea below. */
const GROUPS = '.sk-brand, .sk-title-top, .sk-title-place, .sk-title-fly, .sk-choices, .sk-places, .sk-credit, .sk-hints, .sk-facts, .sk-row, .sk-hall-side';
/** A whole column in one hand: a dark name over white lines, or white over dark, reads as two (Nearby.jsx, Dossier.jsx). */
const COLUMN = '.sk-near-words, .sk-page-words, .sk-near-spots';
const HELD = '.sk-title .sk-places'; // these stand on a foot that is dark already (title.css)
// Linear brightness: of the whole group and of its darkest piece, and how long it must last. Under .45 of white to the eye
// (.173 here) behind a single line, paint wins: dark ink on a sea or a wood is gone.
const TURN = { toDark: 0.46, toLight: 0.32, least: 0.2, tooDark: 0.173, dwellMs: 350 };
/** The foot of the title is graded down by the page (title.css, .sk-title-words::before); the grid knows only the picture. Upward from the bottom: share of its height, how dark. */
export const FOOT = { from: 0.54, stops: [[0, 0.74], [0.24, 0.6], [0.56, 0.3], [0.82, 0.09], [1, 0]] };
/** What the eye sees at y (0 the top of the screen, 1 its bottom) where the picture has this light. */
export function underFoot(light, y) {
  const h = (1 - y) / (1 - FOOT.from), i = FOOT.stops.findIndex(([at]) => at > h);
  if (i < 1) return light;
  const [[a, from], [b, to]] = [FOOT.stops[i - 1], FOOT.stops[i]], dark = from + ((to - from) * (h - a)) / (b - a);
  return (light ** (1 / 2.2) * (1 - dark) + 0.045 * dark) ** 2.2;
}
const PIECE = 130; // units: a long line asks piece by piece

const roots = new Set(), plain = new Set();
/** Everything written in `ref` gets its ink while `on`. one: it keeps one ink from the first picture to the last, and a soft shade holds the light back behind it (.sk-shade, title.css). */
export function useWordInk(ref, on = true, one = false) {
  useEffect(() => {
    if (!on) return undefined;
    const el = ref.current;
    roots.add(el); if (one) plain.add(el);
    return () => { roots.delete(el); plain.delete(el); };
  }, [ref, on, one]);
}

/** How dark the shade behind light words has to be, 0..1: under them no more than a fifth of white is left. */
export const shadeFor = (light) => Math.min(0.58, Math.max(0, 1 - (0.17 / Math.max(light, 1e-3)) ** (1 / 2.2)));

/** The ink of a group of words, from the light under its pieces: { dark, since }. `now` null: no hesitation. */
export function turnInk(ink, lights, now) {
  const mean = lights.reduce((a, b) => a + b, 0) / lights.length;
  const want = mean > (ink.dark ? TURN.toLight : TURN.toDark) && Math.min(...lights) > (ink.dark ? TURN.tooDark : TURN.least);
  if (want === ink.dark) ink.since = null;
  else if (now == null || ink.since === undefined || (ink.since !== null && now - ink.since >= TURN.dwellMs)) { ink.dark = want; ink.since = null; } else ink.since ??= now;
  return ink;
}

let inks = new WeakMap();
/** The picture is another one: what the words stood on before says nothing now. */
export const forgetInks = () => { inks = new WeakMap(); };

/** Give every group its ink. grid: the brightness of the picture without the words. view: { w, h, u }. */
export function inkWords(grid, view, now) {
  const groups = new Map();
  const cell = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v * n)));
  for (const root of roots) {
    const all = plain.has(root) ? [] : null;
    for (const el of root.querySelectorAll(WORDS)) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      if (el.closest(HELD)) continue;
      const foot = el.closest('.sk-title-words') && (r.top + r.bottom) / 2 / view.h;
      const group = el.closest(COLUMN) ?? el.closest(GROUPS) ?? el;
      if (!all && !groups.has(group)) groups.set(group, []);
      const n = Math.ceil(r.width / (PIECE * view.u)), y0 = cell(1 - r.bottom / view.h, grid.h), y1 = cell(1 - r.top / view.h, grid.h);
      for (let i = 0; i < n; i++) {
        const x0 = cell((r.left + (r.width * i) / n) / view.w, grid.w), x1 = cell((r.left + (r.width * (i + 1)) / n) / view.w, grid.w);
        let sum = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) sum += grid.data[y * grid.w + x];
        const light = sum / ((y1 - y0 + 1) * (x1 - x0 + 1));
        if (all) { if (foot < FOOT.from + 0.2) all.push(light); } else groups.get(group).push(foot ? underFoot(light, foot) : light);
      }
    }
    if (all?.length) root.style.setProperty('--shade', shadeFor(all.sort((a, b) => a - b)[Math.floor(all.length * 0.7)]).toFixed(2)); // most of them, not the one cloud behind a single word
  }
  for (const [group, lights] of groups) {
    if (!inks.has(group)) inks.set(group, { dark: false, since: undefined });
    const ink = turnInk(inks.get(group), lights, now).dark ? 'dark' : 'light';
    if (group.dataset.ink !== ink) group.dataset.ink = ink;
  }
}

/** The same for a photograph that covers the picture (object-fit: cover). */
export function inkStill(img) {
  const { innerWidth: w, innerHeight: h } = window;
  const canvas = Object.assign(document.createElement('canvas'), { width: GRID_W * 2, height: GRID_H * 2 });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const box = img.getBoundingClientRect();
  const s = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
  const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
  ctx.setTransform(canvas.width / w, 0, 0, -canvas.height / h, 0, canvas.height); // the grid has its first row at the bottom
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, box.left + (box.width - iw) / 2, box.top + (box.height - ih) / 2, iw, ih);
  const grid = new Grid();
  grid.bytes.set(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  inkWords(grid.fill(), { w, h, u: Math.min(h, (w * 9) / 16) / 1080 }, null);
}
