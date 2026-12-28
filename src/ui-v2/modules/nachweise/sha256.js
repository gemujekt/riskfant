// SHA-256 of a file, read in parts. Web Crypto needs the whole file in memory and is missing without a
// secure context; reading in parts keeps the interface responsive and works for a file of any size, also
// when the application is opened from disk. Texts and structures are hashed in src/export/integrity.js.
const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** Compresses the blocks of 64 bytes in `bytes` from `from` to `to` into the state `h`. */
function compress(h, w, bytes, from, to) {
  let a0 = h[0] | 0;
  let b0 = h[1] | 0;
  let c0 = h[2] | 0;
  let d0 = h[3] | 0;
  let e0 = h[4] | 0;
  let f0 = h[5] | 0;
  let g0 = h[6] | 0;
  let h0 = h[7] | 0;
  for (let at = from; at < to; at += 64) {
    for (let i = 0, p = at; i < 16; i += 1, p += 4)
      w[i] = (bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3];
    for (let i = 16; i < 64; i += 1) {
      const x = w[i - 15] | 0;
      const y = w[i - 2] | 0;
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (((w[i - 16] + s0) | 0) + ((w[i - 7] + s1) | 0)) | 0;
    }
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    let e = e0;
    let f = f0;
    let g = g0;
    let k = h0;
    for (let i = 0; i < 64; i += 1) {
      const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t0 = (((k + s1) | 0) + (g ^ (e & (f ^ g)))) | 0;
      const t1 = (t0 + ((K[i] + w[i]) | 0)) | 0;
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (s0 + ((a & b) | (c & (a | b)))) | 0;
      k = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
    e0 = (e0 + e) | 0;
    f0 = (f0 + f) | 0;
    g0 = (g0 + g) | 0;
    h0 = (h0 + k) | 0;
  }
  h[0] = a0;
  h[1] = b0;
  h[2] = c0;
  h[3] = d0;
  h[4] = e0;
  h[5] = f0;
  h[6] = g0;
  h[7] = h0;
}

export class Sha256 {
  #h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  #w = new Int32Array(64);
  #rest = new Uint8Array(64);
  #restLength = 0;
  #length = 0;

  /** @param {Uint8Array} bytes */
  update(bytes) {
    this.#length += bytes.length;
    let at = 0;
    if (this.#restLength) {
      at = Math.min(64 - this.#restLength, bytes.length);
      this.#rest.set(bytes.subarray(0, at), this.#restLength);
      this.#restLength += at;
      if (this.#restLength < 64) return this;
      compress(this.#h, this.#w, this.#rest, 0, 64);
      this.#restLength = 0;
    }
    const end = at + Math.floor((bytes.length - at) / 64) * 64;
    compress(this.#h, this.#w, bytes, at, end);
    this.#rest.set(bytes.subarray(end));
    this.#restLength = bytes.length - end;
    return this;
  }

  /** The checksum as 64 hexadecimal digits; ends the calculation. */
  hex() {
    const length = this.#length;
    const tail = new Uint8Array(this.#restLength < 56 ? 64 : 128);
    tail.set(this.#rest.subarray(0, this.#restLength));
    tail[this.#restLength] = 0x80;
    const view = new DataView(tail.buffer);
    // The length in bits as a 64-bit number; a file is far below 2^53 bytes.
    view.setUint32(tail.length - 8, Math.floor(length / 0x20000000));
    view.setUint32(tail.length - 4, (length * 8) >>> 0);
    compress(this.#h, this.#w, tail, 0, tail.length);
    return [...this.#h].map((x) => x.toString(16).padStart(8, '0')).join('');
  }
}

const CHUNK = 2 * 1024 * 1024;

/**
 * Checksum of a Blob or File as 64 hexadecimal digits. Reads part by part, so the page stays usable;
 * `onProgress` receives the share read so far (0 to 1), `signal` ends the calculation (AbortError).
 */
export async function hashBlob(blob, { chunk = CHUNK, onProgress, signal } = {}) {
  const sha = new Sha256();
  for (let at = 0; at < blob.size; at += chunk) {
    signal?.throwIfAborted();
    const part = await blob.slice(at, at + chunk).arrayBuffer();
    signal?.throwIfAborted();
    sha.update(new Uint8Array(part));
    onProgress?.(Math.min(1, (at + chunk) / blob.size));
    // A turn of the event loop between two parts: input and drawing come first.
    if (at + chunk < blob.size) await new Promise((next) => setTimeout(next, 0));
  }
  signal?.throwIfAborted();
  return sha.hex();
}
