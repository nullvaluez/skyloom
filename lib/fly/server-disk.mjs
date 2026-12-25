// Server only: what took seconds to fetch and work out is made once, whoever asks and whichever build runs.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * keep = keptOnDisk('survey'); bytes = await keep(name, make), where make() is asked only for what is not on the disk yet.
 * whole(bytes): is this file what was written? most: files one server adds, at the most. Without a disk everything is made again.
 * turbopackIgnore: these paths are known only while the server runs. Without the word the build packs the whole project, 1.3 GB, into the server.
 */
export function keptOnDisk(what, { dir = path.join(/* turbopackIgnore: true */ tmpdir(), `skyloom-${what}`), most = 4000, whole = () => true } = {}) {
  let written = 0;
  return async (name, make) => {
    const file = path.join(/* turbopackIgnore: true */ dir, name), had = await readFile(/* turbopackIgnore: true */ file).catch(() => null);
    if (had && whole(had)) return had;
    const made = await make(), part = `${file}.${process.pid}.${written}`;
    // Under another name first, so that nobody ever reads half a file.
    if (written++ < most) void mkdir(/* turbopackIgnore: true */ dir, { recursive: true }).then(() => writeFile(/* turbopackIgnore: true */ part, made)).then(() => rename(/* turbopackIgnore: true */ part, file)).catch(() => {});
    return made;
  };
}
