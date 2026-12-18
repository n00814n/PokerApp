// Wandelt die Schrift Cinzel (Fett) in das Three.js-Schriftformat um, nur mit den Zeichen des Titels.
// Gleiche Umrechnung wie three/examples/jsm/loaders/TTFLoader.js. Aufruf: node tools/make-font.mjs
import { readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";
const buf = readFileSync("node_modules/@fontsource/cinzel/files/cinzel-latin-700-normal.woff");
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const round = Math.round, scale = 100000 / ((font.unitsPerEm || 2048) * 72);
const glyphs = {};
for (const ch of new Set("Poker-Kasse".split(""))) {
  const g = font.charToGlyph(ch);
  let o = "";
  for (const c of g.path.commands) {
    o += (c.type.toLowerCase() === "c" ? "b" : c.type.toLowerCase()) + " ";
    for (const [x, y] of [["x", "y"], ["x1", "y1"], ["x2", "y2"]]) if (c[x] !== undefined) o += round(c[x] * scale) + " " + round(c[y] * scale) + " ";
  }
  glyphs[ch] = { ha: round(g.advanceWidth * scale), x_min: round(g.xMin * scale), x_max: round(g.xMax * scale), o };
}
const json = { glyphs, familyName: "Cinzel Bold", ascender: round(font.ascender * scale), descender: round(font.descender * scale),
  underlinePosition: font.tables.post.underlinePosition, underlineThickness: font.tables.post.underlineThickness,
  boundingBox: { xMin: font.tables.head.xMin, xMax: font.tables.head.xMax, yMin: font.tables.head.yMin, yMax: font.tables.head.yMax }, resolution: 1000 };
writeFileSync("src/cinzel-title.json", JSON.stringify(json));
console.log("Glyphen:", Object.keys(glyphs).join(""), JSON.stringify(json).length, "Bytes");
