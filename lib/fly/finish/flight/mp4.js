/**
 * The smallest MP4 file that every player opens: one video and one sound track, the index in front so that it starts
 * at once when it is shared. ISO/IEC 14496-12 (boxes), -14 (AAC in MP4), -15 (H.264 in MP4).
 */
const bytes = (v, n) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) & 255);
const u16 = (v) => bytes(v, 2);
const u32 = (v) => bytes(v, 4);
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const zero = (n) => new Array(n).fill(0);
const MATRIX = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824].flatMap(u32);

function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
function box(type, ...parts) {
  const inside = join(parts);
  return join([u32(inside.length + 8), text(type), inside]);
}
const full = (type, version, flags, ...parts) => box(type, [version, ...bytes(flags, 3)], ...parts);
const list = (type, rows, flags = 0) => full(type, 0, flags, u32(rows.length), rows.flat());

/** Equal neighbours as one row: [count, value]. */
function runs(values) {
  const out = [];
  for (const v of values) {
    if (out.at(-1)?.[1] === v) out.at(-1)[0]++;
    else out.push([1, v]);
  }
  return out;
}

const PRIMARIES = { bt709: 1, smpte170m: 6, bt470bg: 5, bt2020: 9 };
const TRANSFER = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 };
const SPACE = { rgb: 0, bt709: 1, smpte170m: 6, bt470bg: 5 };
const coded = (track) => [...zero(6), ...u16(1), ...(track.kind === 'video'
  ? [...zero(16), ...u16(track.width), ...u16(track.height), ...u32(0x480000), ...u32(0x480000), ...zero(4), ...u16(1), ...zero(32), 0, 24, 255, 255]
  : [...zero(8), ...u16(track.channels), ...u16(16), ...zero(4), ...u16(track.rate), 0, 0])];

function sampleEntry(track) {
  const { config } = track;
  const setup = new Uint8Array(config.description ?? []);
  if (track.kind === 'video') {
    const c = config.colorSpace;
    const colour = c?.matrix ? [box('colr', text('nclx'), u16(PRIMARIES[c.primaries] ?? 1), u16(TRANSFER[c.transfer] ?? 1), u16(SPACE[c.matrix] ?? 1), [c.fullRange ? 128 : 0])] : [];
    return box('avc1', coded(track), box('avcC', setup), ...colour);
  }
  if (track.config.codec === 'opus') return box('Opus', coded(track), box('dOps', [0, track.channels], u16(312), u32(track.rate), u16(0), [0]));
  const part = (tag, ...inside) => { const b = inside.flat(); return [tag, b.length, ...b]; };
  const decoder = part(4, [0x40, 0x15], zero(3), u32(track.bitrate), u32(track.bitrate), part(5, [...setup]));
  return box('mp4a', coded(track), full('esds', 0, 0, part(3, u16(track.id), [0], decoder, part(6, [2]))));
}

/** offsets: where in the file each chunk of samples begins. */
function trackBox(track, offsets) {
  const { samples, kind, scale } = track;
  const length = samples.reduce((n, s) => n + s.duration, 0);
  const millis = Math.round((1000 * length) / scale);
  const video = kind === 'video';
  const keys = samples.flatMap((s, i) => (s.key ? [u32(i + 1)] : []));
  const perChunk = [];
  track.chunks.forEach((c, i) => { if (perChunk.at(-1)?.[1] !== c.length) perChunk.push([i + 1, c.length]); });
  const table = box('stbl',
    full('stsd', 0, 0, u32(1), sampleEntry(track)),
    list('stts', runs(samples.map((s) => s.duration)).map(([n, d]) => [...u32(n), ...u32(d)])),
    ...(video ? [list('stss', keys)] : []),
    list('stsc', perChunk.map(([first, n]) => [...u32(first), ...u32(n), ...u32(1)])),
    full('stsz', 0, 0, u32(0), u32(samples.length), samples.flatMap((s) => u32(s.data.length))),
    list('stco', offsets.map(u32)));
  return box('trak',
    full('tkhd', 0, 7, zero(8), u32(track.id), zero(4), u32(millis), zero(8), zero(4), u16(video ? 0 : 256), zero(2), MATRIX, u32((track.width ?? 0) * 65536), u32((track.height ?? 0) * 65536)),
    box('mdia',
      full('mdhd', 0, 0, zero(8), u32(scale), u32(length), [0x55, 0xc4, 0, 0]),
      full('hdlr', 0, 0, zero(4), text(video ? 'vide' : 'soun'), zero(12), text('Skyloom'), [0]),
      box('minf', video ? full('vmhd', 0, 1, zero(8)) : full('smhd', 0, 0, zero(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table)));
}

/**
 * tracks: [{ kind 'video' or 'audio', config (what the encoder says of its stream), scale (ticks a second),
 * samples [{ data: Uint8Array, duration (ticks), key }], width, height | rate, channels, bitrate }]. Returns a Blob.
 */
export function writeMp4(tracks) {
  tracks.forEach((track, i) => {
    track.id = i + 1;
    // Half a second of one, half a second of the other.
    track.chunks = [];
    let left = 0;
    for (const s of track.samples) {
      if (left <= 0) {
        track.chunks.push([]);
        left = track.scale / 2;
      }
      track.chunks.at(-1).push(s);
      left -= s.duration;
    }
  });
  const most = Math.max(...tracks.map((t) => t.chunks.length));
  const order = [];
  for (let i = 0; i < most; i++) for (const t of tracks) if (t.chunks[i]) order.push([t, t.chunks[i]]);
  const head = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41'));
  const millis = Math.max(...tracks.map((t) => (1000 * t.samples.reduce((n, s) => n + s.duration, 0)) / t.scale));
  const index = (start) => {
    const offsets = new Map(tracks.map((t) => [t, []]));
    let at = start;
    for (const [t, chunk] of order) {
      offsets.get(t).push(at);
      for (const s of chunk) at += s.data.length;
    }
    return box('moov', full('mvhd', 0, 0, zero(8), u32(1000), u32(Math.round(millis)), u32(65536), u16(256), zero(10), MATRIX, zero(24), u32(tracks.length + 1)), ...tracks.map((t) => trackBox(t, offsets.get(t))));
  };
  const first = head.length + index(0).length + 8; // its size does not depend on the numbers in it
  const data = order.flatMap(([, chunk]) => chunk.map((s) => s.data));
  return new Blob([head, index(first), new Uint8Array([...u32(data.reduce((n, d) => n + d.length, 8)), ...text('mdat')]), ...data], { type: 'video/mp4' });
}
