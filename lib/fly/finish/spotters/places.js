/**
 * The hillsides where people wait with cameras. lat, lon of a stand: the edge itself, found in the relief
 * (art/finish/spotters/build-places.mjs) and pulled to the brink the game draws (ledge() in service.js). people: how
 * many stand there; shore: level ground, he stands where the list says. grit: how much of the finer ground a long
 * lens would see is drawn into the print (grit.js); none in a city.
 * open: how high
 * what stands behind reaches where the relief knows nothing of it, a skyline or the sea, as a slope from his eye. lower: what he
 * says of one who had only the sky behind him. name goes on the print, so it is what the people there say.
 */
export const PLACES = Object.freeze([
  {
    id: 'mach-loop', name: 'Mach Loop', land: 'Wales', lat: 52.7048, lon: -3.8462, lower: 'Stay below the ridge',
    stands: [
      { id: 'cad-east', name: 'Cad East', lat: 52.7033, lon: -3.84521, people: 7 },
      { id: 'cad-west', name: 'Cad West', lat: 52.70913, lon: -3.84651, people: 4 },
    ],
  },
  {
    id: 'east-river', name: 'New York', land: 'New York', lat: 40.7058, lon: -73.9965, grit: 0, open: 0.2, lower: 'Lower, the city behind you',
    stands: [{ id: 'pebble-beach', name: 'Brooklyn Bridge Park', lat: 40.7042, lon: -73.9908, people: 4, shore: true }],
  },
  {
    id: 'maho', name: 'Sint Maarten', land: 'Caribbean', lat: 18.0408, lon: -63.1225, grit: 0.3, open: 0.02, lower: 'Lower, the sea behind you',
    stands: [{ id: 'maho-beach', name: 'Maho Beach', lat: 18.0398, lon: -63.1207, people: 8, shore: true }],
  },
  {
    id: 'rainbow', name: 'Rainbow Canyon', land: 'Death Valley', lat: 36.3595, lon: -117.5450, lower: 'Stay below the rim',
    stands: [
      { id: 'crowley', name: 'Father Crowley', lat: 36.3571, lon: -117.54352, people: 6 },
      { id: 'crowley-west', name: 'Crowley West', lat: 36.35547, lon: -117.56159, people: 3 },
    ],
  },
]);
