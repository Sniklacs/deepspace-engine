// Browser shim for node:crypto in the capture bundle ONLY.
// auth.ts calls crypto.randomBytes(n).toString("hex") — served from
// WebCrypto; hashing helpers exist but are only exercised if a
// driven surface calls them (the fitting surfaces never do).
class ByteString extends Uint8Array {
  toString(encoding) {
    if (encoding === "hex") return [...this].map((b) => b.toString(16).padStart(2, "0")).join("");
    return super.toString();
  }
}
const cryptoShim = {
  randomBytes: (n) => {
    const out = new ByteString(n);
    globalThis.crypto.getRandomValues(out);
    return out;
  },
  randomUUID: () => globalThis.crypto.randomUUID(),
  createHash: () => {
    throw new Error("crypto.createHash is unavailable in the capture harness");
  },
};
export default cryptoShim;
export const { randomBytes, randomUUID, createHash } = cryptoShim;
