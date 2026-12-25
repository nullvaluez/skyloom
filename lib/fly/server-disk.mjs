// Server only: what took seconds to fetch and work out is made once, whoever asks and whichever build runs.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * keep = keptOnDisk('survey'); bytes = await keep(name, make), where make() is asked only for what is not on the disk yet.
 * whole(bytes): is this file what was written? most: files one server adds, at the most. Without a disk everything is made again.
 */
export function keptOnDisk(what, { dir = path.join(tmpdir(), `skyloom-${what}`), most = 4000, whole = () => true } = {}) {
  let written = 0;
  return async (name, make) => {
    const file = path.join(dir, name), had = await readFile(file).catch(() => null);
    if (had && whole(had)) return had;
    const made = await make(), part = `${file}.${process.pid}.${written}`;
    // Under another name first, so that nobody ever reads half a file.
    if (written++ < most) void mkdir(dir, { recursive: true }).then(() => writeFile(part, made)).then(() => rename(part, file)).catch(() => {});
    return made;
  };
}
