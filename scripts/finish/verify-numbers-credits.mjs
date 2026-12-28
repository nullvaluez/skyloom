/** Whose outlines and house numbers FINISH_NUMBERS shows, and that they are named: in the bar with the switch, not without it; every register with its licence in CREDITS.md, and no other is shown (lib/fly/finish/numbers/registers.js). */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
register('../_node-resolve.mjs', import.meta.url);
const { COUNTIES_CREDIT, COUNTY, LICENCES, OUTLINES, REGISTERS, shown } = await import('../../lib/fly/finish/numbers/registers.js'), credits = fs.readFileSync(new URL('../../CREDITS.md', import.meta.url), 'utf8');
let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

const not = REGISTERS.filter(([where, name, id, own = id]) => !credits.includes(`- ${where}: ${name.replace('*', '...')} — [${LICENCES[own]?.[0]}](${LICENCES[own]?.[1]})${LICENCES[own]?.[2] ? `. ${LICENCES[own][2]}` : ''}`)), out = OUTLINES.filter(([who, id]) => !credits.includes(`- ${who} — [${LICENCES[id]?.[0]}](${LICENCES[id]?.[1]})`));
check('every register whose numbers are shown stands in CREDITS.md with its licence', REGISTERS.length > 20 && !not.length, `${REGISTERS.length} registers${not.length ? `; not: ${not.map(([w]) => w).join(', ')}` : ''}`);
check('and so does whoever drew the outlines', !out.length, out.map(([w]) => w).join(', '));
check('counties of the United States are shown where the law of their state makes them public record, not where they keep them', shown('us/ca/alameda', 'LicenseRef-Public-Domain-US-CA-Law') && shown('us/fl/leon', 'LicenseRef-Public-Domain-US-FL-Law') && shown('us/id/ada', 'CC-BY-4.0') && !shown('us/ny/city_of_new_york', 'LicenseRef-Proprietary') && !shown('us/mi/oakland', 'LicenseRef-Proprietary') && !shown('us/ga/leon', 'LicenseRef-Public-Domain-US-FL-Law') && !shown('us/xx/new', 'CC-BY-4.0'));
const kept = REGISTERS.filter(([, , id]) => id === 'LicenseRef-Proprietary'); check('five that their release calls proprietary are shown by the terms of their publishers, whose credit stands as they ask for it', kept.length === 5 && kept.every(([, name, , own]) => /^us\//.test(name) && !name.endsWith('*') && LICENCES[own]?.length === 3 && credits.includes(LICENCES[own][2])), kept.map(([w]) => w).join('; '));
check('each is shown under its own terms and no others', REGISTERS.every(([, name, id]) => shown(name.replace('*', '31/statewide'), id) && (id === 'LicenseRef-Proprietary' || !shown(name.replace('*', '31/statewide'), 'LicenseRef-Proprietary'))) && !shown('au/countrywide', 'LicenseRef-Proprietary') && !shown('jp/tokyo', 'CC-BY-4.0') && !shown('new/countrywide', 'CC-BY-4.0') && !shown(undefined, undefined));
check('registers that put numbers on the neighbour are not shown, whatever their terms', ['at/countrywide', 'cl/countrywide', 'co/countrywide', 'it/countrywide', 'pt/countrywide', 'es/countrywide'].every((name) => !shown(name, 'CC-BY-4.0')));

/** The counties that are asked themselves (finish/numbers/counties.js): each publisher of the table has its line, and what it wants said stands there word for word. */
{
  const { layers } = JSON.parse(fs.readFileSync(new URL('../../public/finish/numbers/counties.json', import.meta.url), 'utf8')), asked = new Set(layers.map((l) => l.publisher)), named = new Set(COUNTIES_CREDIT.map(([who]) => who));
  const unnamed = [...asked].filter((who) => !named.has(who)), idle = [...named].filter((who) => !asked.has(who)), absent = COUNTIES_CREDIT.filter(([who, where, word, url, notice]) => !url || !credits.includes(`- ${who}: ${where} — [${word}](${url})${notice ? `. ${notice}` : ''}`));
  check('every publisher of a county that is asked has its line in CREDITS.md with its terms address, and no other is named', asked.size > 40 && !unnamed.length && !idle.length && !absent.length, `${asked.size} publishers${[...unnamed, ...idle, ...absent.map(([w]) => w)].length ? `; not so: ${[...unnamed, ...idle, ...absent.map(([w]) => w)].join(', ')}` : ''}`);
  const notices = [...new Set(layers.map((l) => l.credit).filter(Boolean))]; check('the notices publishers require stand there word for word', notices.length === 4 && notices.every((n) => credits.includes(n) && COUNTIES_CREDIT.some((c) => c[4] === n)) && layers.filter((l) => l.publisher.startsWith('SEMCOG')).every((l) => /^Copyright © 2026 SEMCOG\. All Rights Reserved\./.test(l.credit)), `${notices.length} notices`);
  const STATES = { GA: 'Georgia', ID: 'Idaho', LA: 'Louisiana', MI: 'Michigan', MO: 'Missouri', NH: 'New Hampshire', PA: 'Pennsylvania', SC: 'South Carolina' }; check('no county register passes for one of the shelf, and a point of one passes as what it is', shown(COUNTY.dataset, COUNTY.license) && !shown(COUNTY.dataset, 'CC-BY-4.0') && !shown('us/mi/oakland', COUNTY.license) && layers.every((l) => STATES[l.state]));
}

/** What the bar says in the satellite style, with the switch or without it: asked in a process of its own, for the switches are read once. */
const bar = (on) => { const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', `import { register } from 'node:module'; register('./scripts/_node-resolve.mjs', 'file:///${fileURLToPath(new URL('../../', import.meta.url)).replaceAll('\\', '/')}'); globalThis.window = { location: { search: '${on ? '?flags=FINISH_NUMBERS' : ''}' } }; const { attributionsFor } = await import('./lib/fly/tile-sources.js'); console.log(JSON.stringify(attributionsFor('satellite', null)));`], { cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8' }); try { return JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { return [{ label: r.stderr.slice(-300), href: '' }]; } };
const on = bar(true), off = bar(false), mine = on.filter((a) => /National Address Database/.test(a.label)), regions = new Set(REGISTERS.map(([where]) => where.split(',')[0])).size - 1;
check('with FINISH_NUMBERS the bar names them all the time, without it nothing is new', mine.length === 1 && ['OpenStreetMap', 'Microsoft', 'Google', 'Esri', 'Overture', LICENCES['own-MA'][2], 'Colorado', 'Oregon', 'MnGeo'].every((w) => mine[0].label.includes(w)) && /^https:/.test(mine[0].href) && on.length === off.length + 1 && off.length > 5, `${on.length} and ${off.length} entries`);
const label = mine[0]?.label ?? ''; check('the bar names SEMCOG, the three counties that ask it and the states whose county governments are asked', ['SEMCOG', 'Ottawa County', 'Wayne County Pennsylvania', 'Berrien County', 'county governments of Georgia, Idaho, Louisiana, Michigan, Missouri, New Hampshire, Pennsylvania and South Carolina (CREDITS.md)'].every((w) => label.includes(w)));
check('and counts the registers right', mine[0]?.label.includes(`${regions} other`), `${regions} besides the United States`);

/** The line under a photograph: every letter as wide as it is drawn. */
{
  const { linesOf } = await import('../../lib/fly/finish/flight/credit-line.js'), wide = (s) => s.length * 6.1, all = ['Skyloom', ...on.map((a) => a.label)].join('   ');
  const row = [[1920, 1080], [2560, 1440], [5120, 1440], [1280, 720]].map(([w, h]) => { const size = Math.max(11, Math.round(h / 90)), room = w - 3 * size, lines = linesOf(all, (s) => (wide(s) * size) / 14, room); return { w, lines, ok: lines.every((s) => (wide(s) * size) / 14 <= room) && lines.join(' ').replace(/\s+/g, ' ') === all.replace(/\s+/g, ' ') }; });
  check('under a photograph the names stand unsqueezed, in as many lines as they take, and none is lost', row.every((r) => r.ok) && row[0].lines.length > 1 && row[0].lines.length < 5, row.map((r) => `${r.w}: ${r.lines.length}`).join(', '));
}
