import { contactLabel, typeNameFor } from '../airport-watch-board.mjs';
import { localClockAt } from '../airport-watch-sky.mjs';

// A selected board row can be behind the observer, stale, or behind a
// building. Only name an aircraft at the shutter on a verified, centred lock.
export function exposureNotes(runtime, place, now = Date.now()) {
  const w = runtime.airportWatch, field = w.airport;
  const track = w.selected && runtime.traffic?.tracks?.get(w.selected);
  const locked = track?.fix1 && !track.stale && w.tracking && w.observatory?.selectedIsVisible
    && w.lockError() < w.lockTolerance();
  const clock = localClockAt(field.a.lat, field.a.lon, now);
  const local = new Date(now + clock.offsetH * 3600000);
  const date = local.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const bearing = Math.round(-(w.roomHeading + w.yaw) * 180 / Math.PI);
  return {
    code: field.ident || String(field.id).split(':')[0], airport: field.name, place,
    date, time: clock.text, zone: clock.zone,
    bearing: String((bearing % 360 + 360) % 360).padStart(3,'0') + '°',
    power: Number(w.optics.mag.toFixed(1)) + '×',
    label: locked ? contactLabel(track.meta, track.hex) : '',
    type: locked ? typeNameFor(track.meta) || track.meta?.t || '' : '',
  };
}

// Store original, credited captures. No base64 strings in the flight save,
// no background writes or silent eviction of older photographs.
export const JOURNAL_LIMIT = 24;
export const FULL = 'Journal full';

function transact(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('skyloom-lounge-journal', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('photos', mode);
        let result, failure;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure || tx.error);
        run(tx.objectStore('photos'), (value) => { result = value; }, (reason) => { failure = reason; tx.abort(); });
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export function saveExposure(frame) {
  return transact('readwrite', (store, done, fail) => {
    const count = store.count();
    count.onsuccess = () => {
      if (count.result >= JOURNAL_LIMIT) return fail(new Error(FULL));
      const add = store.add(frame);
      add.onsuccess = () => done(add.result);
    };
  });
}

export function loadExposures() {
  return transact('readonly', (store, done) => {
    const request = store.getAll();
    request.onsuccess = () => done(request.result.reverse());
  });
}

export function removeExposure(id) {
  return transact('readwrite', store => store.delete(id));
}

export function downloadPhoto(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Extend the paper below the frame. The image and its attribution are
// copied at native resolution, with no crop, stretch or overprinting.
export async function printExposure(frame) {
  const src = await createImageBitmap(frame.blob);
  const sheet = document.createElement('canvas');
  const w = src.width, h = src.height;
  const unit = Math.round(Math.max(w / 64, 12));
  const pad = unit * 1.5;
  sheet.width = w + 2 * pad;
  sheet.height = h + pad + unit * 6;
  try {
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#f6f1e4';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.drawImage(src, pad, pad);
    ctx.translate(pad, h + pad);
    ctx.fillStyle = '#183934';
    ctx.font = `bold ${2.65 * unit}px sans-serif`;
    ctx.fillText(frame.code, 0, 3.9 * unit, w * .25);
    ctx.font = `bold ${unit * 1.25}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText([frame.label, frame.type].filter(Boolean).join('  ') || frame.airport, w, 2.48 * unit, w * .71);
    ctx.font = `${unit}px monospace`;
    ctx.fillText([frame.date, frame.time, frame.zone, frame.bearing, frame.power].join('  '), w, 4.24 * unit, w * .71);
  } finally {
    src.close();
  }
  return new Promise((resolve, reject) => sheet.toBlob(blob => blob ? resolve(blob) : reject(new Error('Print failed'))));
}
