'use client';
/* eslint-disable react-hooks/immutability -- the mesh and its uniforms are the scene's imperative bus. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { toNative } from '@/lib/fly/finish/image/api';
import { REACH_M, askGround, buildFalls, createFallsMesh, placeFall } from '@/lib/fly/finish/nature/falls';
import { FALLS } from '@/lib/fly/finish/nature/falls-table';
import { iceAt } from '@/lib/fly/finish/nature/season';

const R = 6378137, PLACES = FALLS.map(placeFall);

/** The great waterfalls (lib/fly/finish/nature/falls.js). Looks round once in two seconds; the shader does the rest. */
export function FallsLayer({ runtime, flight }) {
  const mesh = useMemo(() => createFallsMesh(), []), root = useRef(null), last = useRef({ at: -9, near: [], ground: [] });
  useEffect(() => { const group = root.current, release = toNative(mesh); group?.add(mesh); return () => { release(); group?.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }; }, [mesh]);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime, L = last.current, U = mesh.material.uniforms;
    U.uTime.value = now % 7200;
    if (now - L.at < 2) return;
    L.at = now;
    const near = PLACES.filter((f) => Math.hypot(f.x - flight.pos.x, f.z - flight.pos.z) < REACH_M * f.k);
    if (!near.length) { mesh.visible = false; L.near = near; return; }
    const groundAt = (x, z) => runtime.engine?.getGroundAt?.((x / R) * (180 / Math.PI), Math.atan(Math.sinh(-z / R)) * (180 / Math.PI))?.elev, ground = near.map((f) => askGround(f, groundAt));
    // The rock is drawn finer as one comes near: follow it when it has moved.
    const same = near.length === L.near.length && near.every((f, i) => f === L.near[i] && ground[i].every((h, j) => Math.abs(h - L.ground[i][j]) < 1.2 || !Number.isFinite(h) && !Number.isFinite(L.ground[i][j])));
    const of = runtime.season?.of, month = of ? of.fall : 0; U.uFlow.value = month ? 0.72 : 1; U.uIce.value = of ? iceAt(of, ground[0].find(Number.isFinite) ?? 0) : 0; U.uK.value = near[0].k;
    if (same) return;
    L.near = near; L.ground = ground;
    const made = buildFalls(near.map((f, i) => ({ f, ground: ground[i] })), near[0].x, near[0].z); mesh.geometry.dispose();
    if (made) { mesh.geometry = made; mesh.position.set(near[0].x, 0, near[0].z); }
    mesh.visible = !!made;
  }, -44);
  return <group ref={root} />;
}
