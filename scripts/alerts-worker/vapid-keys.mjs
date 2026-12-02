// Prints a new VAPID key pair for the alerts engine (setup step 3 in scripts/alerts-worker/wrangler.toml).
// Usage: node scripts/alerts-worker/vapid-keys.mjs
// The public key is public (browsers get it from /push). The private JWK is a secret: paste it only into
// `wrangler secret put VAPID_PRIVATE_JWK`, never into a file in this repository. A new pair invalidates every
// existing sign-up (browsers must sign up again), so make one only once.
if (process.argv.length > 2) { console.error("This script takes no arguments."); process.exit(1); }
const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const raw = new Uint8Array(await subtle.exportKey("raw", kp.publicKey));
const jwk = await subtle.exportKey("jwk", kp.privateKey);
delete jwk.key_ops; delete jwk.ext;
console.log("VAPID_PUBLIC=" + Buffer.from(raw).toString("base64url"));
console.log("VAPID_PRIVATE_JWK=" + JSON.stringify(jwk));
