// The HTML response identifies the build that served the tab, including
// when two local worktrees have different output directories.
function flightBuildId(html) {
  const chunks = [];
  for (const entry of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try { chunks.push(JSON.parse(entry[1])); } catch { /* Other bootstrap payload. */ }
  }
  return chunks.join('').match(/"b":"([^"\n]+)"/)?.[1] ?? null;
}

module.exports = { flightBuildId };
