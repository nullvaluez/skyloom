/**
 * Does this wall have shop fronts at pavement level? One rule for the wall (CITY)
 * and for the light it throws on the pavement (LAND). Pure, runs in workers. CITY owns the file.
 *
 * props { hM, areaM2, cls, landuse }: height, footprint, building class, land use under it.
 * edge  { lenM, roadClass, roadM }: wall length, OpenMapTiles class of the nearest street, distance to it.
 */
const STREETS = new Set(['primary', 'secondary', 'tertiary']);
const NEVER = new Set(['house', 'shed', 'industrial', 'civic', 'garage', 'garages', 'church', 'school', 'hospital']);
export function isShopEdge({ hM, areaM2, cls, landuse }, { lenM, roadClass, roadM }) {
  if (hM < 4 || areaM2 < 80 || lenM < 5 || roadM > 26 || NEVER.has(cls)) return false;
  return STREETS.has(roadClass) || landuse === 'commercial' || landuse === 'retail';
}
