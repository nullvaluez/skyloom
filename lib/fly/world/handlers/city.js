/**
 * ONE WORLD: the world worker's 'city-*' job kinds (lib/fly/world/world.worker.js).
 * Owned by the city stream. Each entry is `kind: async (payload) => result` or
 * `=> ({ result, transfer })`. Nothing here may read a flag block or a pin.
 */
export const handlers = {};
