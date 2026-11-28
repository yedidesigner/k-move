// Usage: KMOVE_CASE_ASSET_KEY=... node scripts/seal-case-assets.mjs private/service-cases
// Plaintext and service keys must stay outside version control. Re-run with the
// same production key when changing any of these instructor-only materials.
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const directory = process.argv[2];
const keyText = process.env.KMOVE_CASE_ASSET_KEY;
if (!directory || !/^[a-f\d]{64}$/i.test(keyText ?? "")) throw new Error("Input directory and a 32-byte hex key are required");
const key = Buffer.from(keyText, "hex");
const output = resolve("src/server/case-assets");
const chunkBytes = 2 * 1024 * 1024;
const manifest = {};
await mkdir(output, { recursive: true });
for (const name of (await readdir(directory)).sort()) {
  if (!/^[\w.-]+\.(pdf|json|jpg|zip|html)$/.test(name)) throw new Error("Unexpected private filename");
  const fileId = createHash("sha256").update(name).digest("hex").slice(0, 32);
  const plain = await readFile(resolve(directory, name));
  manifest[fileId] = plain.byteLength;
  for (let i = 0; i * chunkBytes < plain.byteLength; i++) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from("kmove-case-v1\n" + name + "\n" + i));
    const ciphertext = Buffer.concat([iv, cipher.update(plain.subarray(i * chunkBytes, (i + 1) * chunkBytes)), cipher.final(), cipher.getAuthTag()]);
    await writeFile(resolve(output, fileId + "-" + i + ".b64"), ciphertext.toString("base64"));
  }
}
await writeFile(resolve(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
