/** Where the game runs: in a browser, or as a program of its own (desktop/). The one place that asks; without the program everything here says no and costs nothing. */
const bridge = () => globalThis.window?.skyloom ?? null;
export const shell = {
  /** True in the program. */
  get program() { return bridge()?.program === true; },
  /** Of Electron, or null in a browser. */
  get version() { return bridge()?.version ?? null; },
};
