import eiffel from '../paris/eiffel-tower.mjs';

/** The tower of Paris Las Vegas, 1999: 540 ft (164.6 m), Gustave Eiffel's drawings at half scale (Wikipedia). Its legs stand through the roof of the casino. */
export default (k, site) => k.scaled(0.4988, () => eiffel(k, site));
