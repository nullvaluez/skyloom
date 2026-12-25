'use client';
import { useInputDevice } from '@/lib/fly/finish/screens/focus-stack';

const PAD = { accept: 'A', back: 'B', sections: 'LB RB', resume: 'Start', second: 'X' };
const KEYS = { accept: 'Enter', back: 'Esc', sections: 'Tab', resume: 'Esc', second: 'X' };

/** A key cap for the device last used; a mouse player sees keys. */
export function Key({ act, children }) {
  const pad = useInputDevice() === 'pad';
  const label = children ?? (pad ? PAD : KEYS)[act];
  return <kbd className="sk-key" data-round={pad && label.length === 1 ? '' : undefined}>{label}</kbd>;
}
