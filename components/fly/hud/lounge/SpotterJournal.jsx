'use client';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, Camera, ChevronLeft, ChevronRight, Download, ImageDown, Trash2, X } from 'lucide-react';
import { downloadPhoto, JOURNAL_LIMIT, loadExposures, printExposure, removeExposure } from '@/lib/fly/lounge/spotter-journal';

// Only the current photograph is decoded, even with a full journal.
function Print({ frame, miniature = false }) {
  const image = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(frame.blob);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [frame]);
  return (
    <figure className="sj-print">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img ref={image} alt={miniature ? '' : [frame.label, frame.airport, frame.place].filter(Boolean).join(', ')} />
      <figcaption>
        <b>{frame.code}</b>
        <div>
          <strong>{frame.label ? [frame.label,frame.type].filter(Boolean).join(' · ') : frame.airport}</strong>
          <span>{frame.place} · {frame.bearing} · {frame.power}</span>
        </div>
        <div><strong>{frame.date}</strong><span>{frame.time} {frame.zone}</span></div>
      </figcaption>
    </figure>
  );
}

export function JournalReceipt({ frame, onOpen }) {
  return (
    <button type="button" className="sj-receipt" onClick={onOpen} data-testid="journal-receipt">
      <Print frame={frame} miniature />
      <span role="status">Saved to journal</span>
    </button>
  );
}

export function SpotterJournal({ onClose, onPhoto, saving }) {
  const dialog = useRef(null);
  const [frames, setFrames] = useState(null);
  const [index, setIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const frame = frames?.[index];
  const count = frames?.length || 0;
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (saving) return;
    let active = true;
    loadExposures().then(list => { if (active) setFrames(list); }, () => {
      if (active) setError('Local storage is unavailable. Photos will download directly.');
    });
    return () => { active = false; };
  }, [saving]);
  const go = (step) => {
    if (busy || !count || deleting) return;
    setError('');
    setIndex(i => (i + step + count) % count);
  };
  const remove = async () => {
    setBusy(true);
    try {
      await removeExposure(frame.id);
      setFrames(list => list.filter(item => item.id !== frame.id));
      setIndex(Math.max(0, Math.min(index,count - 2)));
      setError('');
    } catch {
      setError('Could not remove this photo. Try again.');
    } finally {
      setBusy(false);
      setDeleting(false);
    }
  };
  const print = async () => {
    setBusy(true);
    try {
      downloadPhoto(await printExposure(frame), `${frame.code}-${frame.filename}`);
      setError('');
    } catch {
      setError('Could not create a print. Download the original instead.');
    } finally { setBusy(false); }
  };
  return (
    <dialog ref={dialog} className="sj-book" aria-label="Spotter’s journal" data-testid="spotter-journal"
      onCancel={event => { event.preventDefault(); if (deleting) setDeleting(false); else onClose(); }}
      onClick={event => { if (event.target === dialog.current) onClose(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'ArrowLeft') go(-1);
        if (event.key === 'ArrowRight') go(1);
        if (event.key.toLowerCase() === 'j' && !event.repeat) onClose();
      }}>
      <div className="sj-page">
        <header><BookOpen size={22} /><h2>Spotter’s journal</h2>
          <button type="button" aria-label="Close journal" onClick={onClose}><X size={22} /></button>
        </header>
        {error && <p role="alert">{error}</p>}
        {!frames && !error && <p role="status">Opening journal…</p>}
        {frame ? <>
          <Print key={frame.id} frame={frame} />
          <nav aria-label="Photographs">
            <button type="button" aria-label="Previous photo" disabled={busy || count < 2 || deleting} onClick={() => go(-1)}><ChevronLeft /></button>
            <span aria-live="polite">{index + 1} of {count}</span>
            <button type="button" aria-label="Next photo" disabled={busy || count < 2 || deleting} onClick={() => go(1)}><ChevronRight /></button>
          </nav>
          <footer>
            {deleting ? <>
              <span>Remove this photo?</span>
              <button type="button" disabled={busy} onClick={() => setDeleting(false)}>Cancel</button>
              <button type="button" disabled={busy} onClick={remove}>Remove</button>
            </> : <>
              <button type="button" aria-label="Remove photo" onClick={() => setDeleting(true)} disabled={busy}><Trash2 size={18} /></button>
              <button type="button" onClick={() => downloadPhoto(frame.blob, frame.filename)}><Download size={16} />Original</button>
              <button type="button" onClick={print} disabled={busy}><ImageDown size={17} />Save print</button>
            </>}
          </footer>
        </> : frames && <div className="sj-start">
          <Camera size={44} strokeWidth={1.3} />
          <h3>Your first photograph</h3>
          <p>Frame the runway or zoom in with the binoculars. The shutter saves the view and your location. A confirmed lock adds the aircraft’s details.</p>
          <button type="button" disabled={saving} onClick={() => { onClose(); onPhoto(); }}><Camera size={18} />Capture this view</button>
        </div>}
        {frames && <small>{count} of {JOURNAL_LIMIT} photos stored in this browser</small>}
      </div>
    </dialog>
  );
}
