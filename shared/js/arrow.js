// arrow.js — la freccia dei vettori, uguale in tutti i laboratori: un'asta sottile di spessore costante sullo schermo
// e una punta conica snella e liscia. Stessa interfaccia di THREE.ArrowHelper (setDirection, setLength, setColor).
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

/** Spessore dell'asta, in pixel. */
export const SHAFT_PX = 1.8;
/** La punta: lunga l'80% di quella chiesta, larga alla base poco più di un terzo della sua lunghezza. */
const SHORT = 0.8, SLIM = 0.36;

const HEAD = new THREE.ConeGeometry(0.5, 1, 20, 1).translate(0, -0.5, 0);     // la cima nell'origine, la base sotto
const UP = new THREE.Vector3(0, 1, 0);

export class Arrow extends THREE.Object3D {
  constructor(dir = new THREE.Vector3(0, 0, 1), origin = new THREE.Vector3(), length = 1, color = 0xffff00, headLength = length * 0.2, headWidth = headLength * 0.6, shaftPx = SHAFT_PX) {
    super();
    this.type = 'Arrow';
    this.position.copy(origin);
    this.line = new LineSegments2(new LineSegmentsGeometry().setPositions([0, 0, 0, 0, 1, 0]), new LineMaterial({ color, linewidth: shaftPx }));
    this.line.matrixAutoUpdate = false; this.line.frustumCulled = false;
    this.cone = new THREE.Mesh(HEAD, new THREE.MeshBasicMaterial({ color }));
    this.cone.matrixAutoUpdate = false;
    this.add(this.line, this.cone);
    this.length = length;
    this.setDirection(dir);
    this.setLength(length, headLength, headWidth);
  }
  setDirection(dir) {
    if (dir.y > 0.99999) this.quaternion.set(0, 0, 0, 1);
    else if (dir.y < -0.99999) this.quaternion.set(1, 0, 0, 0);
    else this.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
  }
  /** headWidth fa solo da limite superiore: la punta resta comunque snella. */
  setLength(length, headLength = length * 0.2, headWidth = Infinity) {
    const h = Math.min(headLength * SHORT, length), w = Math.min(headWidth, h * SLIM);
    this.length = length;
    this.line.scale.set(1, Math.max(1e-6, length - h * 0.6), 1); this.line.updateMatrix();
    this.cone.scale.set(w, h, w); this.cone.position.y = length; this.cone.updateMatrix();
  }
  setColor(color) { this.line.material.color.set(color); this.cone.material.color.set(color); }
  copy(source) {
    super.copy(source, false);
    this.line.copy(source.line); this.cone.copy(source.cone);
    return this;
  }
  dispose() { this.line.geometry.dispose(); this.line.material.dispose(); this.cone.material.dispose(); }
}
