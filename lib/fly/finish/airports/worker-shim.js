// First import of field.worker.js. Next writes `typeof window` as 'object' into worker bundles too, so shared modules that ask
// for it politely fall over a missing window here. They find an empty one: no pins, no storage, a desktop.
globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
