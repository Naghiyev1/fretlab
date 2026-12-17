/* Fretlab click-to-edit tab editor · MIT License */
import * as M from './model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLW = { 1: 96, 2: 66, 4: 48, 8: 38, 16: 32, 32: 30 };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const BENDS = [
  [[0, 2], 'Bend ½ step'], [[0, 4], 'Bend full step'], [[0, 6], 'Bend 1½ steps'],
  [[0, 4, 0], 'Bend & release'], [[0, 2, 0], 'Bend ½ & release'], [[4, 4], 'Pre-bend'], [[4, 0], 'Pre-bend & release'],
];
const BEND_CYCLE = [[0, 2], [0, 4], [0, 4, 0]];
export const SLIDES_OUT = [['sl', 'Slide to the next note'], ['ss', 'Shift slide (pick again)'], ['sou', 'Slide out upwards'], ['sod', 'Slide out downwards']];
export const SLIDES_IN = [['sib', 'Slide in from below'], ['sia', 'Slide in from above']];
export const HARMS = [['nh', 'Natural harmonic'], ['ph', 'Pinch harmonic'], ['ah', 'Artificial harmonic']];

function bendLabel(p) {
  const top = Math.max(...p), amt = { 1: '¼', 2: '½', 4: 'full', 6: '1½', 8: '2' }[top] ?? String(top / 4);
  if (p[0] > 0) return p.at(-1) < p[0] ? `pre ${amt}↘` : `pre ${amt}`;
  return p.length > 2 && p.at(-1) < top ? `${amt}↗↘` : `${amt}↗`;
}
function rhythmSvg(b) {
  let s = '';
  if (b.d >= 2) s += `<line x1="10" y1="${b.d === 2 ? 11 : 2}" x2="10" y2="22"/>`;
  const flags = Math.max(0, Math.log2(b.d) - 2);
  for (let i = 0; i < flags; i++) s += `<path d="M10 ${22 - i * 5} q6
