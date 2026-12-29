'use client';
import { Suspense } from 'react';
import {
  FINISH_AIRCRAFT_ON, FINISH_CITY_ON, FINISH_COCKPIT_ON, FINISH_FLIGHT_ON,
  FINISH_IMAGE_ON, FINISH_LAND_ON, FINISH_SCREENS_ON, FINISH_SKY_ON,
  FINISH_EFFECTS_ON, FINISH_GAME_ON, FINISH_LANDMARKS_ON, FINISH_NATURE_ON, FINISH_PACE_ON, FINISH_PHYSICS_ON,
  FINISH_AIRPORTS_ON, FINISH_HOMES_ON, FINISH_LIGHT_ON, FINISH_NEWYEAR_ON, FINISH_ROCKET_ON, FINISH_LIFE_ON, FINISH_WING_ON, FINISH_SPOTTERS_ON, FINISH_LANDING_ON,
  FINISH_FOOT_ON, FINISH_NUMBERS_ON, FINISH_DOORSTEP_ON, FINISH_ADDRESS_ON, FINISH_ENCOUNTERS_ON,
} from '@/lib/fly/finish-line';
import * as aircraft from './aircraft/mounts';
import * as city from './city/mounts';
import * as cockpit from './cockpit/mounts';
import * as flight from './flight/mounts';
import * as image from './image/mounts';
import * as land from './land/mounts';
import * as screens from './screens/mounts';
import * as sky from './sky/mounts';
import * as effects from './effects/mounts';
import * as game from './game/mounts';
import * as landmarks from './landmarks/mounts';
import * as nature from './nature/mounts';
import * as pace from './pace/mounts';
import * as physics from './physics/mounts';
import * as airports from './airports/mounts';
import * as homes from './homes/mounts';
import * as light from './light/mounts';
import * as newyear from './newyear/mounts';
import * as rocket from './rocket/mounts';
import * as life from './life/mounts';
import * as spotters from './spotters/mounts';
import * as wing from './wing/mounts';
import * as landing from './landing/mounts';
import * as foot from './foot/mounts';
import * as numbers from './numbers/mounts';
import * as doorstep from './doorstep/mounts';
import * as address from './address/mounts';
import * as encounters from './encounters/mounts';

/**
 * FINISH LINE (FLY_FINISH_LINE.md): the one place its areas enter the scene and
 * the page. An area fills in its own mounts.jsx and never edits this file.
 * Each mount has its own Suspense: a loading asset must not blank the scene.
 */
const AREAS = [
  ['image', FINISH_IMAGE_ON, image],
  ['sky', FINISH_SKY_ON, sky],
  ['land', FINISH_LAND_ON, land],
  ['city', FINISH_CITY_ON, city],
  ['aircraft', FINISH_AIRCRAFT_ON, aircraft],
  ['cockpit', FINISH_COCKPIT_ON, cockpit],
  ['flight', FINISH_FLIGHT_ON, flight],
  ['screens', FINISH_SCREENS_ON, screens],
  ['pace', FINISH_PACE_ON, pace],
  ['nature', FINISH_NATURE_ON, nature],
  ['landmarks', FINISH_LANDMARKS_ON, landmarks],
  ['effects', FINISH_EFFECTS_ON, effects],
  ['physics', FINISH_PHYSICS_ON, physics],
  ['game', FINISH_GAME_ON, game],
  ['light', FINISH_LIGHT_ON, light],
  ['homes', FINISH_HOMES_ON, homes],
  ['airports', FINISH_AIRPORTS_ON, airports],
  ['newyear', FINISH_NEWYEAR_ON, newyear],
  ['rocket', FINISH_ROCKET_ON, rocket],
  ['life', FINISH_LIFE_ON, life],
  ['spotters', FINISH_SPOTTERS_ON, spotters],
  ['wing', FINISH_WING_ON, wing],
  ['landing', FINISH_LANDING_ON, landing],
  ['foot', FINISH_FOOT_ON, foot],
  ['numbers', FINISH_NUMBERS_ON, numbers],
  ['doorstep', FINISH_DOORSTEP_ON, doorstep],
  ['address', FINISH_ADDRESS_ON, address],
  ['encounters', FINISH_ENCOUNTERS_ON, encounters],
].filter(([, on]) => on);

const slot = (part) => {
  const mounts = AREAS.filter(([, , m]) => m[part]).map(([key, , m]) => [key, m[part]]);
  return function FinishSlot(props) {
    return mounts.map(([key, Mount]) => <Suspense key={key} fallback={null}><Mount {...props} /></Suspense>);
  };
};

export const FinishWorld = slot('World');
export const FinishRoot = slot('Root');
export const FinishShell = slot('Shell');
