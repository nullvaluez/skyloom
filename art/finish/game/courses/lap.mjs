/**
 * Round Manhattan, for wings too wide to go under the bridges: past Liberty, up the Hudson with the towers above one,
 * one long bend over the reservoir in Central Park, down the East River and over all four bridges into the evening.
 */
export default {
  id: 'lap',
  place: 'manhattan',
  name: 'Round Manhattan',
  origin: [40.735, -73.99],
  beat: 4.6,
  radius: 75,
  pacer: 'airliner',
  lay: { smooth: 1300, smoothY: 1100 },
  view: { lat: 40.7095, lon: -74.0105, y: 240, tall: 480 },
  clear: { ground: 45, roof: 60 },

  knots: [
    [40.6600, -74.0440, 330, { name: 'run-up' }],
    [40.6730, -74.0425, 250, { name: 'harbour', ring: 85 }],
    [40.6890, -74.0398, 160, { name: 'Liberty', ring: 75 }],
    [40.7075, -74.0246, 85, { name: 'the Hudson', straight: true }],
    [40.7480, -74.0137, 85, { name: 'Chelsea' }],
    [40.7700, -74.0010, 190, { name: 'turn', hold: 0.1 }],
    [40.7880, -73.9790, 380, { name: 'the West Side', hold: 0.1 }],
    [40.7850, -73.9590, 430, { name: 'the reservoir', ring: 80 }],
    [40.7710, -73.9450, 330, { name: 'Roosevelt Island', hold: 0.2 }],
    [40.7560, -73.9560, 230, { name: 'Queensboro Bridge', ring: 80 }],
    [40.7350, -73.9680, 185, { name: 'East River', hold: 0.2 }],
    [40.7135, -73.9725, 175, { name: 'Williamsburg Bridge', ring: 75 }],
    [40.7072, -73.9870, 175, { name: 'over the bridges', hold: 0.2 }],
    [40.7000, -74.0060, 200, { name: 'the Battery', hold: 0.2 }],
    [40.6890, -74.0210, 280, { name: 'Governors Island', ring: 85 }],
    [40.6740, -74.0350, 380, { name: 'outro' }],
  ],
};
