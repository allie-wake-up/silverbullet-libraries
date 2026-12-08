// HTML fixtures for the Print engine tests.

// Eight sections of 4 lines (calibrated: 12pt -> 2 pages, 9pt -> 1), as the plan describes (verses use their first 4 lines).
const section = (name, lines) =>
  `<h2>${name}</h2><p>${lines.slice(0, 4).join("<br>")}</p>`;
const V1 = [
  "We hung the lanterns on the fence",
  "and watched them sway like they had sense",
  "the river hummed a borrowed tune",
  "beneath a half-forgotten moon",
  "the screen door sang its rusty song",
  "and summer stayed a week too long",
];
const CHORUS = [
  "Oh paper lanterns, burn real slow",
  "light the way where the low roads go",
  "and if the wind should call your name",
  "I'll fold you back into the flame",
];
const V2 = [
  "The porch light flickered, so did we",
  "two shadows on a hickory tree",
  "you said the dark was only borrowed",
  "we'd pay it back sometime tomorrow",
  "the crickets kept the count for us",
  "like they knew which ones to trust",
];
const BRIDGE = [
  "And every wick runs down to wire",
  "every song runs out of choir",
  "but hold it up, hold it high",
  "a little paper in the sky",
];
const V3 = [
  "Now the fence is leaning west",
  "the lanterns gone like all the rest",
  "but every June the river knows",
  "the tune we hummed, the way it goes",
  "I hang one up, I let it ride",
  "I leave the screen door open wide",
];
const OUTRO = [
  "Burn real slow, burn real slow",
  "light the way where the low roads go",
];

export const SONG_HTML =
  `<h1>Paper Lanterns</h1><p>Capo 2 · Key of G</p>` +
  section("Verse 1", V1) +
  section("Chorus", CHORUS) +
  section("Verse 2", V2) +
  section("Chorus", CHORUS) +
  section("Bridge", BRIDGE) +
  section("Verse 3", V3) +
  section("Chorus", CHORUS) +
  section("Outro", [...OUTRO, ...OUTRO]);

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
export const LONG_LIST = `<ul>${range(200)
  .map((i) => `<li>Item ${i}</li>`)
  .join("\n")}</ul>`;
export const LONG_TABLE = `<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody>${range(
  150,
)
  .map((i) => `<tr><td>a${i}</td> <td>b${i}</td></tr>`)
  .join("\n")}</tbody></table>`;
export const LONG_CODE = `<pre><code>${range(200)
  .map((i) => `line ${i} of code`)
  .join("\n")}</code></pre>`;
export const LONG_PARA = `<p>${range(120)
  .map((i) => `Lyric line ${i}`)
  .join("<br>\n")}</p>`;
export const BIG_IMG = `<p><img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='2000' height='6000'/>"></p>`;
export const LONG_DOC = range(2000)
  .map((i) => `<p>Paragraph line ${i}</p>`)
  .join("");
// SilverBullet's markdownToHtml renders fenced code as <pre> with <br> lines and no <code>.
export const LONG_CODE_BR = `<pre>${range(200)
  .map((i) => `code line ${i}`)
  .join("<br>")}</pre>`;

// ---- Fixtures shaped like SilverBullet 3.0.1's real markdownToHtml output ----
// Paragraphs are <span class="p"> with <br/> line breaks; blocks are separated
// by top-level <br/>; tables have no <tbody>; code is <pre> with <br/>.
const sbPara = (lines) => `<span class="p">${lines.join("<br/>")}</span>`;
const sbSection = (name, lines) =>
  `<h2>${name}</h2><br/>${sbPara(lines.slice(0, 4))}<br/>`;
export const SB_SONG =
  `<h1>Paper Lanterns</h1><br/>${sbPara(["Capo 2 · Key of G"])}<br/>` +
  sbSection("Verse 1", V1) +
  sbSection("Chorus", CHORUS) +
  sbSection("Verse 2", V2) +
  sbSection("Chorus", CHORUS) +
  sbSection("Bridge", BRIDGE) +
  sbSection("Verse 3", V3) +
  sbSection("Chorus", CHORUS) +
  sbSection("Outro", [...OUTRO, ...OUTRO]);
export const SB_CONTIG_SONG = `<h1>Song</h1><br/>${sbPara(range(30).map((i) => `Lyric line ${i}`))}`;
export const SB_LONG_PARA = sbPara(range(120).map((i) => `Lyric line ${i}`));
export const SB_LONG_LIST = `<ul>${range(200)
  .map((i) => `<li><span class="p">Item ${i}</span></li>`)
  .join("")}</ul>`;
export const SB_TABLE = `<table><thead><tr><td>A</td><td>B</td></tr></thead>${range(
  150,
)
  .map((i) => `<tr><td>a${i}</td><td>b${i}</td></tr>`)
  .join("")}</table>`;
export const SB_NESTED = `<ul><li><span class="p">Parent</span><ul>${range(150)
  .map((i) => `<li><span class="p">Child ${i}</span></li>`)
  .join("")}</ul></li><li><span class="p">After</span></li></ul>`;
export const SB_PROSE = sbPara([
  range(5000)
    .map((i) => `word${i}`)
    .join(" "),
]);
export const SB_QUOTE = `<blockquote> ${sbPara(range(120).map((i) => ` quote line ${i}`))}</blockquote>`;
export const SB_CODE = `<pre >${range(200)
  .map((i) => `code ${i}`)
  .join("<br/>")}</pre>`;
export const SB_TASK = `<ul><li><span class="sb-task" data-external-task-ref="Songs/X@130"><input type="checkbox" data-state=" "> <a href="/Songs/X%40130" class="wiki-link" data-ref="Songs/X@130">Songs/X@130</a> task item</span></li></ul>`;
export const SB_2000_PARAS = range(2000)
  .map((i) => sbPara([`Paragraph line ${i}`]))
  .join("<br/><br/>");
export const SB_2000_LIST = `<ul>${range(2000)
  .map((i) => `<li><span class="p">item ${i}</span></li>`)
  .join("")}</ul>`;
