/** 72340 -> 1:12.3 */
export function clock(ms) {
  const tenths = Math.max(0, Math.round(ms / 100));
  const m = Math.floor(tenths / 600);
  const s = (tenths % 600) / 10;
  return m ? `${m}:${s.toFixed(1).padStart(4, '0')}` : s.toFixed(1);
}
/** With hundredths, for a result: 1:12.34 */
export function exact(ms) {
  const c = Math.max(0, Math.round(ms / 10));
  const m = Math.floor(c / 6000);
  const s = (c % 6000) / 100;
  return m ? `${m}:${s.toFixed(2).padStart(5, '0')}` : s.toFixed(2);
}
