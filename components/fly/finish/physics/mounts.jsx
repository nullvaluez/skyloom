'use client';
// Everything FINISH_PHYSICS mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { FINISH_PHYSICS_CFG } from '@/lib/fly/finish-line';
import { shipNear } from '@/lib/fly/finish/physics/ship/places';

/** The ship at sea. Away from its waters this is one look at the map a second; its code comes when one is near. */
function ShipAtSea({ runtime, flight }) {
  const gl = useThree((s) => s.gl), parent = useRef(null), harbour = useRef(null);
  useEffect(() => {
    let alive = true, asked = false;
    const look = () => {
      if (asked || !shipNear(flight.pos)) return;
      asked = true;
      import('@/lib/fly/finish/physics/ship/harbour').then(({ createHarbour }) => { if (alive) harbour.current = createHarbour({ gl, parent: parent.current, runtime, flight }); }).catch(() => { asked = false; });
    };
    const timer = setInterval(look, 1000);
    look();
    return () => { alive = false; clearInterval(timer); harbour.current?.dispose(); harbour.current = null; };
  }, [gl, runtime, flight]);
  useFrame(() => harbour.current?.hand(), -51); // before GAME reads Enter
  // After the flight has moved the deck, with the other things that stand in the world.
  useFrame(({ camera }, dt) => harbour.current?.update(Math.min(dt, 0.1), camera, gl.domElement.height), -46);
  return <group ref={parent} name="ship-at-sea" />;
}

export const World = FINISH_PHYSICS_CFG.ship === false ? null : ShipAtSea;
export const Root = null;
export const Shell = null;
