# Security policy

CryptoPriceTicker.com is a static site: no accounts, logins, payments or wallets (a small edge rule hides the repository's working files from the public site).
Prices load in your browser straight from public exchange feeds; watchlists, holdings and alerts stay in your
browser's local storage. The one exception is opt-in: a visitor who turns on alerts with the site closed sends that browser's
push address and each alert's coin and USD price to `/push` (`functions/push.js`), which keeps them in a Cloudflare D1
database until the alert is sent, the visitor turns it off, or 180 days pass. See the [trust page](https://cryptopriceticker.com/trust/) for details.

## Reporting a vulnerability

- **Preferred:** use GitHub's private reporting ("Report a vulnerability" on this repository's
  Security tab), so details aren't public before a fix.
- If that option isn't shown, open an issue that says you have a security report and asks for a
  private contact, **without** the details.

Useful reports include: script injection or CSP bypasses, a way to make the site show false prices
or data, problems with the embeddable widget (`/embed/`) on other sites, and leaked credentials.

Machine-readable contact: [`/.well-known/security.txt`](https://cryptopriceticker.com/.well-known/security.txt).
