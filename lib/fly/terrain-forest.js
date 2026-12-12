// The hierarchy budgets draw work. Its representatives are always existing
// stems, so crossing a LOD boundary cannot move a tree onto a road or a cliff.
export const FOREST_ROOTS = 4;
export const FOREST_MAX_GRADE = 1.18;
const keepFraction = [1, .88, .32, .096];

export function forestRepresentatives(levels, ranks) {
  const roots = [null];
  for (let level = 1; level <= 3; level++) {
    const groups = levels[level];
    const table = new Int32Array(groups.length / 7 * FOREST_ROOTS).fill(-1);
    for (let offset = 0; offset < groups.length; offset += 7) {
      const dest = offset / 7 * FOREST_ROOTS, first = groups[offset + 5], end = first + groups[offset + 6];
      const insert = id => {
        if (id < 0 || ranks[id] >= keepFraction[level]) return;
        let at = dest;
        while (at < dest + FOREST_ROOTS && table[at] >= 0 && ranks[table[at]] <= ranks[id]) at++;
        if (at === dest + FOREST_ROOTS) return;
        for (let i = dest + FOREST_ROOTS - 1; i > at; i--) table[i] = table[i - 1];
        table[at] = id;
      };
      for (let child = first; child < end; child++) {
        if (level === 1) insert(child);
        else for (let j = 0; j < FOREST_ROOTS; j++) insert(roots[level - 1][child * FOREST_ROOTS + j]);
      }
    }
    roots.push(table);
  }
  return roots;
}

// Grade is rise per horizontal metre. Opposite samples catch both sides of
// a ridge, including the case where a centred derivative would cancel out.
export function forestGrade(center, east, west, north, south, reachM) {
  if (!Number.isFinite(center) || !Number.isFinite(east) || !Number.isFinite(west) ||
      !Number.isFinite(north) || !Number.isFinite(south) || !(reachM > 0)) return NaN;
  return Math.hypot(Math.max(Math.abs(east - center), Math.abs(west - center)),
    Math.max(Math.abs(north - center), Math.abs(south - center))) / reachM;
}

export function woodedSlope(grade, seed) {
  if (!Number.isFinite(grade) || grade >= FOREST_MAX_GRADE) return false;
  const t = Math.max(0, (grade - .46) / (FOREST_MAX_GRADE - .46));
  return seed < 1 - t * t * (3 - 2 * t);
}
