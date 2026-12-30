/** The farm's own flag: a white unicorn with a rainbow mane on lilac. */
import * as THREE from 'three';

export function unicornFlag(): THREE.Texture {
  const W = 1024, H = 772, c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, '#a98bf0');
  sky.addColorStop(1, '#7f6be0');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // A rainbow behind it.
  ['#ff8fb3', '#ffb37a', '#ffe08a', '#a5e6b0', '#8fd3f7'].forEach((color, i) => {
    g.strokeStyle = color;
    g.lineWidth = 35;
    g.beginPath();
    g.arc(520, 800, 660 - i * 34, Math.PI, 0);
    g.stroke();
  });
  const star = (x: number, y: number, r: number): void => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? r * 0.5 : r;
      g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    g.closePath();
    g.fillStyle = g.strokeStyle = '#fff3b8';
    g.lineJoin = 'round';
    g.lineWidth = r * 0.3;
    g.fill();
    g.stroke();
  };
  for (const [x, y, r] of [[120, 130, 36], [900, 130, 38], [250, 62, 18], [905, 640, 24], [800, 60, 18], [70, 300, 17]] as const) star(x, y, r);

  const blob = (fill: string, draw: () => void): void => {
    g.beginPath();
    draw();
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  // Mane behind the neck: locks that swing out to the left, longest first.
  const lock = (color: string, x: number, y: number, tx: number, ty: number, fat: number): void =>
    blob(color, () => {
      g.moveTo(x, y);
      g.bezierCurveTo(x - fat * 1.7, y + 10, tx + fat * 0.95, ty - fat * 0.75, tx, ty);
      g.bezierCurveTo(tx + fat * 1.5, ty + fat * 0.25, x + fat * 0.4, y + fat * 2.2, x + fat * 0.9, y + fat * 0.5);
    });
  lock('#8f9bff', 330, 470, 150, 735, 100);
  lock('#7fd0f5', 345, 390, 128, 640, 100);
  lock('#8fe0ae', 365, 315, 128, 530, 98);
  lock('#ffe07d', 390, 245, 150, 425, 92);
  lock('#ffb070', 420, 190, 190, 325, 84);
  lock('#ff86b0', 450, 150, 250, 235, 74);
  // Horn
  const gold = g.createLinearGradient(560, 220, 700, 30);
  gold.addColorStop(0, '#ffc04d');
  gold.addColorStop(1, '#fff0b0');
  blob(gold as unknown as string, () => {
    g.moveTo(532, 208);
    g.lineTo(704, 26);
    g.lineTo(606, 262);
  });
  g.strokeStyle = '#eda53a';
  g.lineWidth = 7;
  g.lineCap = 'round';
  for (const t of [0.16, 0.36, 0.55, 0.73]) {
    g.beginPath();
    g.moveTo(532 + 172 * t, 208 - 182 * t);
    g.quadraticCurveTo(585 + 125 * t, 246 - 200 * t, 606 + 98 * Math.max(0, t - 0.06), 262 - 236 * Math.max(0, t - 0.06));
    g.stroke();
  }
  // Head and neck in one soft line.
  const white = g.createLinearGradient(400, 150, 640, 772);
  white.addColorStop(0, '#ffffff');
  white.addColorStop(1, '#f1e6ff');
  blob(white as unknown as string, () => {
    g.moveTo(268, 772);
    g.bezierCurveTo(330, 640, 340, 470, 372, 340);
    g.bezierCurveTo(385, 270, 415, 215, 450, 195);
    g.bezierCurveTo(425, 130, 430, 80, 452, 52);
    g.bezierCurveTo(505, 85, 530, 130, 532, 186);
    g.bezierCurveTo(610, 205, 655, 270, 690, 340);
    g.bezierCurveTo(715, 385, 775, 405, 790, 468);
    g.bezierCurveTo(805, 545, 745, 582, 680, 570);
    g.bezierCurveTo(630, 560, 600, 545, 568, 545);
    g.bezierCurveTo(545, 620, 590, 700, 640, 772);
  });
  blob('#ffc3d8', () => {
    g.moveTo(462, 92);
    g.bezierCurveTo(494, 118, 508, 150, 506, 184);
    g.bezierCurveTo(480, 172, 458, 134, 462, 92);
  });
  const soft = (x: number, y: number, r: number, color: string): void => {
    const s = g.createRadialGradient(x, y, 4, x, y, r);
    s.addColorStop(0, color);
    s.addColorStop(1, `${color.slice(0, 7)}00`);
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  g.save();
  g.beginPath();
  g.ellipse(722, 492, 78, 82, 0.3, 0, 7);
  g.clip();
  soft(745, 510, 110, '#ffc9dcff');
  g.restore();
  soft(560, 462, 62, '#ff9fc0dd');
  // A sleepy happy eye, a nostril and a smile.
  g.strokeStyle = '#4a2350';
  g.lineWidth = 15;
  g.beginPath();
  g.arc(572, 345, 50, 0.25, Math.PI - 0.35);
  g.stroke();
  g.lineWidth = 11;
  for (const [a, b, x, y] of [[534, 378, 512, 398], [560, 394, 550, 422], [592, 391, 598, 418]] as const) {
    g.beginPath();
    g.moveTo(a, b);
    g.lineTo(x, y);
    g.stroke();
  }
  blob('#b0648c', () => g.ellipse(752, 462, 10, 15, 0.4, 0, 7));
  g.strokeStyle = '#b0648c';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(752, 532);
  g.quadraticCurveTo(700, 545, 668, 510);
  g.stroke();
  // Forelock, in front of everything.
  lock('#ffb070', 530, 172, 432, 356, 46);
  lock('#ff86b0', 540, 168, 494, 318, 46);
  // A white hem.
  g.strokeStyle = '#fff8ff';
  g.lineWidth = 26;
  g.strokeRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
