/**
 * ATLAS, roads (team PLACES): what the map does not say about a street.
 *   side    1 people drive on the right, -1 on the left. By country: ask without a seed
 *   centre  the line between the two directions: 'white' or 'yellow'
 *   lamp    colour of the street lamps, linear light, before their share of white ones
 *   led     share of white lamps, 0..1; coolK: how blue those are, kelvin
 *   lit     how many streets have lamps at all, 0..1 (a village; a city has them everywhere)
 */
const LEFT = 'GBR IRL MLT CYP CYN JEY GGY IMN AUS NZL NFK FJI PNG SLB TON TUV KIR NRU WSM COK NIU PCN JPN THA MYS SGP BRN IDN TLS HKG MAC IND PAK BGD LKA NPL BTN MDV KEN UGA TZA ZMB ZWE MWI MOZ BWA NAM ZAF LSO SWZ MUS SYC JAM BHS BRB TTO GUY SUR ATG DMA GRD KNA LCA VCT AIA MSR TCA VGB VIR CYM BMU FLK SHN';
const YELLOW = 'northAmerica latam CHN KOR PRK TWN NOR VNM JPN PHL THA';
const each = (names, facts) => Object.fromEntries(names.split(' ').map((n) => [n, facts]));
const both = (...tables) => { const out = {}; for (const t of tables) for (const [k, v] of Object.entries(t)) out[k] = { ...out[k], ...v }; return out; };

export const ROADS = both({ world: { side: 1, centre: 'white', lamp: [1, 0.55, 0.2], led: 0.5, coolK: 4000, lit: 0.6 } }, each(LEFT, { side: -1 }), each(YELLOW, { centre: 'yellow' }), {
  northAmerica: { led: 0.55, coolK: 3500, lit: 0.55 }, northEurope: { led: 0.55, coolK: 3000, lit: 0.8 }, centralEurope: { led: 0.5, coolK: 3000, lit: 0.8 }, nordic: { led: 0.6, coolK: 3000, lit: 0.85 }, eastEurope: { led: 0.35, coolK: 4500, lit: 0.5 }, mediterranean: { led: 0.5, coolK: 3500, lit: 0.8 },
  africa: { led: 0.4, coolK: 5500, lit: 0.12 }, southAsia: { led: 0.75, coolK: 5700, lit: 0.35 }, eastAsia: { led: 0.5, coolK: 4500, lit: 0.6 }, japan: { led: 0.85, coolK: 5000, lit: 0.8 }, tropicalAsia: { led: 0.55, coolK: 5500, lit: 0.4 }, latam: { led: 0.6, coolK: 5000, lit: 0.6 }, nearEast: { led: 0.4, coolK: 4500, lit: 0.6 }, northAfrica: { led: 0.3, coolK: 5000, lit: 0.45 }, gulfStates: { led: 0.45, coolK: 4000, lit: 1 },
  egypt: { led: 0.25, lit: 0.6 }, paris: { led: 0.3, coolK: 2700 }, berlin: { led: 0.35, coolK: 2800 }, london: { led: 0.65, coolK: 3500 }, tokyo: { led: 0.85, coolK: 5000 },
});
