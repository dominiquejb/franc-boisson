import * as THREE from 'three/webgpu';
import { seededRandom } from '../scene/random';

let veins: THREE.CanvasTexture | undefined;

/** Red squiggles, growing from the edge of the eye towards the middle. */
export function createVeins() {
  if (veins) return veins;
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const context = canvas.getContext('2d')!;
  const random = seededRandom(5);
  // The middle of the eye is at the top of the picture.
  const pink = context.createLinearGradient(0, 40, 0, 150);
  pink.addColorStop(0, '#e0606000');
  pink.addColorStop(1, '#e0504890');
  context.fillStyle = pink;
  context.fillRect(0, 0, 512, 256);
  context.strokeStyle = '#c01818';
  for (let i = 0; i < 26; i++) {
    let [x, y] = [random(0, 512), 150];
    const end = random(50, 95);
    context.lineWidth = random(1.5, 3.5);
    context.beginPath();
    context.moveTo(x, y);
    while (y > end) context.lineTo((x += random(-9, 9)), (y -= random(5, 11)));
    context.stroke();
  }
  veins = new THREE.CanvasTexture(canvas);
  veins.colorSpace = THREE.SRGBColorSpace;
  return veins;
}
