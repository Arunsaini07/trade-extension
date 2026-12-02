// Pure TypeScript PNG encoder (uncompressed DEFLATE store blocks)
// Generates crisp square app icons for Chrome Extension MV3 without native deps.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function zlibStore(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blocks: Uint8Array[] = [];
  let pos = 0;
  while (pos < raw.length) {
    const len = Math.min(maxBlock, raw.length - pos);
    const isFinal = pos + len >= raw.length ? 1 : 0;
    const block = new Uint8Array(5 + len);
    block[0] = isFinal;
    block[1] = len & 0xff;
    block[2] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    block[3] = nlen & 0xff;
    block[4] = (nlen >>> 8) & 0xff;
    block.set(raw.subarray(pos, pos + len), 5);
    blocks.push(block);
    pos += len;
  }

  const totalBlockBytes = blocks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(2 + totalBlockBytes + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  let offset = 2;
  for (const b of blocks) {
    out.set(b, offset);
    offset += b.length;
  }
  writeU32BE(out, offset, adler32(raw));
  return out;
}

export function generateExtensionIconPng(size: number): Uint8Array {
  const stride = 1 + size * 4;
  const raw = new Uint8Array(stride * size);
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Rounded square mask
      const cx = x < radius ? radius - x : x > size - 1 - radius ? x - (size - 1 - radius) : 0;
      const cy = y < radius ? radius - y : y > size - 1 - radius ? y - (size - 1 - radius) : 0;
      const inside = cx * cx + cy * cy <= radius * radius;

      if (!inside) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Slate dark background (#0F172A) with crisp green/sky candlestick motif
      let r = 15;
      let g = 23;
      let b = 42;

      const nx = x / size;
      const ny = y / size;

      // Three ascending trading bars
      const inBar1 = nx >= 0.2 && nx <= 0.34 && ny >= 0.52 && ny <= 0.78;
      const inBar2 = nx >= 0.43 && nx <= 0.57 && ny >= 0.36 && ny <= 0.78;
      const inBar3 = nx >= 0.66 && nx <= 0.8 && ny >= 0.22 && ny <= 0.78;

      if (inBar1) {
        r = 56;
        g = 189;
        b = 248;
      } else if (inBar2 || inBar3) {
        r = 22;
        g = 163;
        b = 74;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, size);
  writeU32BE(ihdr, 4, size);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIHDR = makeChunk('IHDR', ihdr);
  const cIDAT = makeChunk('IDAT', zlibStore(raw));
  const cIEND = makeChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + cIHDR.length + cIDAT.length + cIEND.length);
  let p = 0;
  out.set(sig, p);
  p += sig.length;
  out.set(cIHDR, p);
  p += cIHDR.length;
  out.set(cIDAT, p);
  p += cIDAT.length;
  out.set(cIEND, p);
  return out;
}
