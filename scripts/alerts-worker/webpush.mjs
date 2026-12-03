// Web Push sender for the alerts Worker: VAPID sign-in (RFC 8292) and message encryption (RFC 8291, aes128gcm),
// written on WebCrypto so it runs in a Worker with no dependencies. Checked by tests/push.cjs, which decrypts the
// output as a browser would.
//
//   sendPush(sub, payload, vapid, opts)
//     sub     { endpoint, p256dh, auth }  as the browser's PushSubscription gave them (base64url)
//     payload string (kept small: one 4 KB record)
//     vapid   { publicKey: base64url raw P-256 point, privateJwk: JWK of the same key, subject: "https://…" }
//   returns the push service's Response (201 sent; 404/410 subscription gone; 429/5xx try later)

const enc = new TextEncoder();
export const b64u = {
  encode(bytes) {
    let s = "";
    for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(str) {
    const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(s + "=".repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
  }
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};
const subtle = () => globalThis.crypto.subtle;

async function hkdf(salt, ikm, info, bytes) {
  const key = await subtle().importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

// RFC 8291 section 3.4 and RFC 8188: one record, no padding. `test` fixes the salt and sender key for tests.
export async function encrypt(payload, p256dh, auth, test = {}) {
  const uaPublic = b64u.decode(p256dh), authSecret = b64u.decode(auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length !== 16) throw new Error("bad subscription keys");
  const as = test.keyPair || (await subtle().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));
  const asPublic = new Uint8Array(await subtle().exportKey("raw", as.publicKey));
  const uaKey = await subtle().importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = test.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const plain = concat(enc.encode(payload), new Uint8Array([2])); // 0x02: last (and only) record
  if (plain.length + 16 > 4096 - 86) throw new Error("payload too large");
  const aes = await subtle().importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: nonce }, aes, plain));
  const header = new Uint8Array(21);
  new DataView(header.buffer).setUint32(16, 4096);
  header.set(salt, 0);
  header[20] = 65;
  return concat(header, asPublic, cipher);
}

// RFC 8292: a JWT signed with the site's VAPID key, valid for 12 hours, for the push service's origin.
export async function vapidHeader(endpoint, vapid, now = Date.now()) {
  const key = await subtle().importKey("jwk", vapid.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = obj => b64u.encode(enc.encode(JSON.stringify(obj)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })}`;
  const sig = await subtle().sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64u.encode(sig)}, k=${vapid.publicKey}`;
}

export async function sendPush(sub, payload, vapid, { ttl = 3600, topic, fetchFn = fetch } = {}) {
  const headers = {
    authorization: await vapidHeader(sub.endpoint, vapid),
    "content-encoding": "aes128gcm",
    "content-type": "application/octet-stream",
    ttl: String(ttl),
    urgency: "high"
  };
  if (topic) headers.topic = topic; // a newer message with the same topic replaces one not yet delivered
  return fetchFn(sub.endpoint, { method: "POST", headers, body: await encrypt(payload, sub.p256dh, sub.auth), signal: AbortSignal.timeout(8000) });
}
