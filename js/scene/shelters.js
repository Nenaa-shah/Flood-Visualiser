/* Shelters in the 3D model: a green sign, and a small hall for the made-up ones. */
import * as THREE from 'three';
import { LAYER_BADGE, ORDER, SHELTER_COLOR } from '../config.js';
import { clamp, css } from '../utils.js';
import { state } from '../state.js';
import { getHeight } from '../logic/grid.js';
import { drawnSprite, gableRoof } from './buildings.js';

// square signs, so they are never mistaken for the round risk badges
const sign = (open) => new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: drawnSprite((x) => {
  const box = (i, r, fill) => { x.beginPath(); x.roundRect(i, i, 128 - 2 * i, 128 - 2 * i, r); x.fillStyle = fill; x.fill(); };
  box(4, 24, '#fff'); box(12, 17, open ? css(SHELTER_COLOR) : '#6b7378');
  x.fillStyle = '#fff';
  x.beginPath(); x.moveTo(64, 22); x.lineTo(108, 60); x.lineTo(98, 60); x.lineTo(98, 104); x.lineTo(30, 104); x.lineTo(30, 60); x.lineTo(20, 60); x.closePath(); x.fill();   // a house
  x.fillStyle = x.strokeStyle = open ? css(SHELTER_COLOR) : '#6b7378'; x.lineCap = 'round';
  if (open) { x.beginPath(); x.arc(64, 61, 9, 0, 7); x.fill(); x.beginPath(); x.roundRect(51, 74, 26, 30, 9); x.fill(); }      // with a person inside
  else { x.lineWidth = 11; x.beginPath(); x.moveTo(49, 64); x.lineTo(79, 94); x.moveTo(79, 64); x.lineTo(49, 94); x.stroke(); }  // or crossed out
}) });
const SIGNS = { open: sign(true), closed: sign(false) };

function hall(group, s, y) {
  const g = new THREE.Group(), mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.75, 0.55), mat(0xf3f1e8)); walls.position.y = -0.025;       // reaches into the slope
  const roof = new THREE.Mesh(gableRoof(0.92, 0.66, 0.24), mat(SHELTER_COLOR)); roof.position.y = 0.35;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.02), mat(0x4d5f68)); door.position.set(0, 0.11, 0.28);
  g.add(walls, roof, door); g.position.set(s.x, y, s.z);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  group.add(g);
}

export function buildShelters(group) {
  const sprites = state.shelters.map((s) => {
    const y = getHeight(s.x, s.z), b = s.building != null ? state.buildings[s.building] : null;
    if (s.kind === 'sample') hall(group, s, y);
    const sp = new THREE.Sprite(SIGNS.open);
    sp.center.set(0.5, 0); sp.renderOrder = ORDER.badge; sp.layers.set(LAYER_BADGE);
    sp.scale.setScalar(s.kind === 'sample' ? 0.5 : clamp(b ? b.userData.badgeSize * 1.1 : 0.24, 0.2, 0.34));
    sp.position.set(s.x, b ? b.userData.topY + 0.05 : y + (s.kind === 'sample' ? 0.66 : 0.12), s.z);
    sp.userData.baseY = sp.position.y;
    group.add(sp);
    return sp;
  });
  return { paint(shelters, visible) {                       // open or closed, and lifted clear of a risk badge or a numbered pin
    sprites.forEach((sp, k) => {
      const s = state.shelters[k], b = s.building != null ? state.buildings[s.building] : null;
      sp.visible = visible && !shelters[k].off;
      sp.material = shelters[k].open ? SIGNS.open : SIGNS.closed;
      let lift = 0;
      if (b) {
        if (b.userData.badge.visible) lift += b.userData.badgeSize * 1.25;
        const pin = state.world.markers.find(m => m.visible && m.userData.building === b);
        if (pin) lift += pin.scale.y;
      }
      sp.position.y = sp.userData.baseY + lift;
    });
  } };
}
