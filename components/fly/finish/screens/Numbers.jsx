/** Every number in the runway figures, the words round it in the words' face. */
export const numbers = (text) => text.split(/(\d[\d.,:]*[°]?)/).map((t, i) => (i % 2 ? <span key={i} className="sk-run">{t}</span> : t));
