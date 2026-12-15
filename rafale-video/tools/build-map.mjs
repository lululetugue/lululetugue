// Pre-projects the Natural Earth 1:50m countries (world-atlas) into SVG paths.
// Output: src/map-data.js  ->  window.MAP = { w, h, paths: {id: d}, pts: {...} }
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoMercator, geoPath, geoCentroid } from 'd3-geo';

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)));
const fc = feature(topo, topo.objects.countries);

const W = 4096;
const proj = geoMercator().scale(W / (2 * Math.PI)).translate([W / 2, 0]);
const top = proj([0, 83.5])[1];
proj.translate([W / 2, -top]);
const H = Math.round(proj([0, -58])[1]);
const path = geoPath(proj).digits(1);

const paths = {};
let i = 0;
for (const f of fc.features) {
  if (f.id === '010') continue; // Antarctica
  const id = f.id ?? `x${i++}`;
  const d = path(f);
  if (d) paths[id] = (paths[id] || '') + d;
}

const r = (p) => p.map((v) => Math.round(v * 10) / 10);
const at = (lon, lat) => r(proj([lon, lat]));
// Hand-placed anchor points (lon, lat) for labels, pins and arcs.
const pts = {
  paris: at(2.35, 48.86), london: at(-0.13, 51.5), berlin: at(13.4, 52.52),
  rome: at(12.5, 41.9), madrid: at(-3.7, 40.42), stockholm: at(18.07, 59.33),
  washington: at(-77.04, 38.9),
  fr: at(2.4, 46.6), uk: at(-1.8, 52.8), de: at(10.4, 51.1), it: at(12.6, 43.0), es: at(-3.7, 40.0), se: at(15.5, 62.5),
  ae: at(54.3, 24.0), in: at(78.9, 22.5), eg: at(29.8, 26.8), id: at(113.9, -0.8), qa: at(51.2, 25.3),
  gr: at(22.0, 39.3), hr: at(15.7, 45.3), rs: at(20.8, 44.0),
  af: at(66.0, 33.9), ly: at(17.2, 27.0), ml: at(-1.5, 17.5), iq: at(43.7, 33.2), sy: at(38.5, 35.0),
};
mkdirSync(new URL('../src', import.meta.url), { recursive: true });
const ty = proj.translate()[1];
const out = `window.MAP=${JSON.stringify({ w: W, h: H, ty, paths, pts })};`;
writeFileSync(new URL('../src/map-data.js', import.meta.url), out);
console.log('countries', Object.keys(paths).length, 'size', (out.length / 1024).toFixed(0) + 'KB', 'W', W, 'H', H);
console.log(pts.paris, pts.washington, pts.id);
