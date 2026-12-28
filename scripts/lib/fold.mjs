// Parts that keep long pages short: used by the coin pages, the weekly report and the comparison pages.
import { ico } from "./nav.mjs";

// A tool, long table or list that stays closed until someone wants it: icon and heading in view, the rest one tap away.
// A link to any id inside it opens it, and a tool's script loads when it opens (assets/lazy.js).
// id: the heading's own id; box: an id for the whole fold; lazy: the tool's script; plain: a line of text, not a heading.
export const fold = ({ id = "", icon, title, body, lazy = "", hash = "", box = "", cls = "", attrs = "", plain = false }) =>
  `<details class="fold${cls ? ` ${cls}` : ""}"${box ? ` id="${box}"` : ""}${lazy ? ` data-lazy-script="/assets/${lazy}.js"` : ""}${hash ? ` data-lazy-hash="${hash}"` : ""}${attrs}>
        <summary>${ico(icon)}${plain ? `<span>${title}</span>` : `<h3 id="${id}">${title}</h3>`}</summary>
        <div class="fold-in">
${body}
        </div>
      </details>`;

// "On this page": links to the page's own sections.
export const jumpNav = links => `<nav class="jump" aria-label="On this page">${links.map(([id, text]) => `<a href="#${id}">${text}</a>`).join("")}</nav>`;
