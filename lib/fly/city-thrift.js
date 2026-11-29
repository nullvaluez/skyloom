import { pinned } from './fly-pins.js';
import { CITY_THRIFT } from './fly-constants.js';

export const cityThrift = () => pinned(CITY_THRIFT, '__flyCityThriftOverride');

export function cityThriftOn() {
  return cityThrift().enabled === true;
}
