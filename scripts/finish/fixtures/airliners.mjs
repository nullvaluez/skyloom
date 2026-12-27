/**
 * What is printed of the four Airbus. [number, mass in t it was for, source]. A a document of the maker or an authority, read for this table; B another open
 * source, read; C known by heart, not looked up again.
 *   ref approach speed (VREF) kt · off take-off distance over 35 ft, with the 15 in a hundred the rules add, m · stop landing distance of the rules, m ·
 *   strike nose angle at which the tail touches, legs pressed in, deg · nose on a 3 degree path, deg
 */
const CAT = 'A Airbus ME1911189 (2020): approach category';
export const AIRBUS = {
  a220: { ref: [130, 58.7, `C; ${CAT} C, 121 to 140 kt`], off: [1900, 70.9, 'B Wikipedia, Airbus A220'], stop: [1510, 58.7, 'B the same'] },
  a320: { ref: [131.5, 67.4, 'A Airbus AC A320, 3-5-0, May 2023'], off: [1951, 79, 'B Wikipedia, A320neo family'], strike: [11.7, 'A ATSB AO-2016-046; Airbus Safety First 5'],
    nose: [4.1, 'A Airbus X06ME2319992 (2026), eye 6.04 m over the wheels at VREF + 5; the angle from the 4.56 m it stands at (AC A320, 4-4-0) and .4 m of leg'] },
  a330: { ref: [142, 191, `B aerocorner.com; ${CAT} D, 141 kt and more`], off: [2770, 251, 'C'], strike: [10.4, 'B Transportation Safety Board of Canada A02F0069 (A330-300, the same hull), from a search result'] },
  a350: { ref: [140, 205, `C; ${CAT} C, at most 140 kt`], off: [2600, 283, 'B Wikipedia, Airbus A350'], stop: [2000, 207, 'B the same'] },
};
/** Nose on a 3 degree path at VREF, deg: A Boeing, visual landing aids data, revision A, June 2026. */
export const NOSE = { b737: 3.1, b757: 5.4, b767: 3.2, b777: 2.9, b787: 2.4 };
