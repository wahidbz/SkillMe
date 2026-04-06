export const TAU = Math.PI * 2;

export const REGULAR_OBJECTS = [
  { id: 'football', name: 'Football', short: 'FB', category: 'ball', colors: ['#ffffff', '#111827'] },
  { id: 'basketball', name: 'Basketball', short: 'BB', category: 'ball', colors: ['#f97316', '#3f1a02'] },
  { id: 'tennis', name: 'Tennis', short: 'TN', category: 'ball', colors: ['#bef264', '#4d7c0f'] },
  { id: 'volleyball', name: 'Volleyball', short: 'VB', category: 'ball', colors: ['#f8fafc', '#38bdf8'] },
  { id: 'rugby', name: 'Rugby', short: 'RG', category: 'ball', colors: ['#8b5e34', '#f8fafc'] },
  { id: 'baseball', name: 'Baseball', short: 'BS', category: 'ball', colors: ['#f8fafc', '#ef4444'] },
  { id: 'bowling', name: 'Bowling', short: 'BW', category: 'ball', colors: ['#111827', '#94a3b8'] },
  { id: 'pingpong', name: 'Ping Pong', short: 'PP', category: 'ball', colors: ['#ffffff', '#d1d5db'] },
  { id: 'golf', name: 'Golf Ball', short: 'GF', category: 'ball', colors: ['#ffffff', '#cbd5e1'] },
  { id: 'hockey', name: 'Hockey Puck', short: 'HK', category: 'ball', colors: ['#1f2937', '#9ca3af'] },
  { id: 'shuttle', name: 'Badminton Shuttle', short: 'BD', category: 'ball', colors: ['#ffffff', '#fb7185'] },
  { id: 'gloves', name: 'Gloves', short: 'GL', category: 'gear', colors: ['#22c55e', '#052e16'] },
  { id: 'helmet', name: 'Helmet', short: 'HM', category: 'gear', colors: ['#facc15', '#334155'] },
  { id: 'goalnet', name: 'Goal Net', short: 'GN', category: 'gear', colors: ['#cbd5e1', '#38bdf8'] },
  { id: 'target', name: 'Target', short: 'TG', category: 'gear', colors: ['#f8fafc', '#ef4444'] },
  { id: 'boxing', name: 'Boxing Gloves', short: 'BX', category: 'gear', colors: ['#ef4444', '#7f1d1d'] },
  { id: 'racket', name: 'Racket', short: 'RK', category: 'gear', colors: ['#10b981', '#14532d'] },
  { id: 'bat', name: 'Bat', short: 'BT', category: 'gear', colors: ['#d97706', '#78350f'] },
  { id: 'stick', name: 'Stick', short: 'ST', category: 'gear', colors: ['#475569', '#e2e8f0'] }
];

export const SPECIAL_OBJECTS = [
  { id: 'bomb', name: 'Bomb', short: 'B!', special: true, colors: ['#111827', '#ef4444'] },
  { id: 'rainbow', name: 'Rainbow Ball', short: 'RB', special: true, colors: ['#a855f7', '#22d3ee'] },
  { id: 'ice', name: 'Ice Ball', short: 'IC', special: true, colors: ['#67e8f9', '#0ea5e9'] },
  { id: 'fire', name: 'Fire Ball', short: 'FR', special: true, colors: ['#f97316', '#ef4444'] },
  { id: 'portal', name: 'Portal', short: 'PT', special: true, colors: ['#8b5cf6', '#ec4899'] }
];

export const OBJECT_MAP = new Map([...REGULAR_OBJECTS, ...SPECIAL_OBJECTS].map((item) => [item.id, item]));

export const LEVELS = generateLevels(200);

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function rand(min = 0, max = 1) {
  return Math.random() * (max - min) + min;
}

export function choice(list) {
  return list[(Math.random() * list.length) | 0];
}

export function angleBetween(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

export function getUnlockedRegulars(levelIndex = 1) {
  const unlockCount = clamp(5 + Math.floor((levelIndex - 1) / 5), 5, REGULAR_OBJECTS.length);
  return REGULAR_OBJECTS.slice(0, unlockCount);
}

export function maybeGetSpecial(levelIndex = 1) {
  const chance = clamp(0.025 + levelIndex * 0.0025, 0.025, 0.12);
  return Math.random() < chance ? choice(SPECIAL_OBJECTS) : null;
}

export function createProjectileType(levelIndex = 1) {
  const special = maybeGetSpecial(levelIndex);
  if (special) return special.id;
  return choice(getUnlockedRegulars(levelIndex)).id;
}

export function getObjectById(id) {
  return OBJECT_MAP.get(id) || REGULAR_OBJECTS[0];
}

export function projectToNearestPath(path, x, y) {
  let best = { progress: 0, point: path.points[0], dist: Number.POSITIVE_INFINITY, index: 0 };
  for (let i = 0; i < path.points.length; i += 1) {
    const p = path.points[i];
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best.dist) {
      best = { progress: path.progresses[i], point: p, dist: d, index: i };
    }
  }
  return best;
}

export function samplePath(path, progress, wobbleTime = 0, movingPath = false) {
  const p = clamp(progress, 0, path.totalLength);
  const lengths = path.progresses;
  let low = 0;
  let high = lengths.length - 1;
  while (low < high) {
    const mid = ((low + high) / 2) | 0;
    if (lengths[mid] < p) low = mid + 1;
    else high = mid;
  }
  const idx = clamp(low, 1, path.points.length - 1);
  const a = path.points[idx - 1];
  const b = path.points[idx];
  const range = lengths[idx] - lengths[idx - 1] || 1;
  const t = (p - lengths[idx - 1]) / range;
  const x = lerp(a.x, b.x, t);
  const y = lerp(a.y, b.y, t);
  if (!movingPath) return { x, y };
  const wobble = 8 + 4 * Math.sin(wobbleTime * 0.0012);
  return {
    x: x + Math.sin(wobbleTime * 0.001 + p * 0.012) * wobble,
    y: y + Math.cos(wobbleTime * 0.0014 + p * 0.01) * wobble * 0.6
  };
}

export function generateLevels(count = 200) {
  const shapes = ['wave', 'spiral', 'arc', 'infinity', 'hex', 'zigzag', 'stadium', 'comet'];
  const levels = [];
  for (let i = 1; i <= count; i += 1) {
    levels.push({
      index: i,
      speed: 52 + i * 2.8,
      baseChainLength: 14 + Math.floor(i * 0.45),
      shape: shapes[(i - 1) % shapes.length],
      movingPath: i % 7 === 0,
      walls: i % 6 === 0,
      portals: i % 9 === 0,
      timer: Math.max(45, 95 - i * 0.2),
      unlocksAtEnd: i % 5 === 0,
      obstacleDensity: clamp(0.2 + i * 0.01, 0.2, 0.8)
    });
  }
  return levels;
}

export function createLevelGeometry(level, width, height) {
  const path = buildPath(level.shape, width, height, level.index);
  const walls = level.walls ? buildWalls(level, width, height) : [];
  const portals = level.portals ? buildPortals(width, height) : [];
  return { path, walls, portals };
}

function buildPath(shape, width, height, seed = 1) {
  const points = [];
  const cx = width / 2;
  const cy = height / 2;
  const margin = Math.min(width, height) * 0.1;
  const rx = width * 0.38;
  const ry = height * 0.3;
  const count = 320;

  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    let x = cx;
    let y = cy;

    switch (shape) {
      case 'wave':
        x = lerp(margin, width - margin, t);
        y = cy + Math.sin(t * TAU * 2 + seed * 0.4) * ry * 0.7;
        break;
      case 'spiral': {
        const ang = t * TAU * 2.7 + seed * 0.15;
        const r = lerp(Math.min(width, height) * 0.42, Math.min(width, height) * 0.12, t);
        x = cx + Math.cos(ang) * r;
        y = cy + Math.sin(ang) * r * 0.85;
        break;
      }
      case 'arc':
        x = cx + Math.cos(lerp(Math.PI * 1.1, Math.PI * 3.2, t)) * rx;
        y = cy + Math.sin(lerp(Math.PI * 1.1, Math.PI * 3.2, t)) * ry * 1.15;
        break;
      case 'infinity': {
        const a = t * TAU;
        x = cx + Math.sin(a) * rx;
        y = cy + Math.sin(a * 2) * ry * 0.75;
        break;
      }
      case 'hex': {
        const verts = [
          { x: cx - rx * 0.9, y: cy },
          { x: cx - rx * 0.45, y: cy - ry },
          { x: cx + rx * 0.45, y: cy - ry },
          { x: cx + rx * 0.9, y: cy },
          { x: cx + rx * 0.45, y: cy + ry },
          { x: cx - rx * 0.45, y: cy + ry },
          { x: cx - rx * 0.9, y: cy }
        ];
        const scaled = t * (verts.length - 1);
        const idx = Math.floor(scaled);
        const lt = scaled - idx;
        const a = verts[idx];
        const b = verts[Math.min(idx + 1, verts.length - 1)];
        x = lerp(a.x, b.x, lt);
        y = lerp(a.y, b.y, lt);
        break;
      }
      case 'zigzag': {
        x = lerp(margin, width - margin, t);
        const bands = 5;
        const step = Math.floor(t * bands);
        const local = (t * bands) - step;
        const left = step % 2 === 0 ? cy - ry : cy + ry;
        const right = step % 2 === 0 ? cy + ry : cy - ry;
        y = lerp(left, right, local);
        break;
      }
      case 'stadium': {
        const a = lerp(-Math.PI / 2, Math.PI * 1.5, t);
        x = cx + Math.cos(a) * rx;
        y = cy + Math.sin(a) * ry;
        if (t < 0.25) x -= rx * 0.25;
        if (t > 0.75) x += rx * 0.25;
        break;
      }
      case 'comet': {
        const a = t * TAU * 1.35;
        const r = rx * (0.45 + t * 0.45);
        x = cx + Math.cos(a + seed * 0.1) * r;
        y = cy + Math.sin(a * 1.4 + seed * 0.1) * ry * 0.65;
        break;
      }
      default:
        x = lerp(margin, width - margin, t);
        y = cy;
        break;
    }

    points.push({ x, y });
  }

  const progresses = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += distance(points[i - 1], points[i]);
    progresses.push(total);
  }
  return { points, progresses, totalLength: total, shape };
}

function buildWalls(level, width, height) {
  const size = Math.max(18, Math.min(width, height) * 0.03);
  const count = 1 + Math.floor(level.index / 18);
  const walls = [];
  for (let i = 0; i < count; i += 1) {
    walls.push({
      x: width * (0.22 + i * 0.18),
      y: height * (0.3 + (i % 2) * 0.25),
      w: size * 2.6,
      h: size * 1.1
    });
  }
  return walls;
}

function buildPortals(width, height) {
  return [{
    a: { x: width * 0.18, y: height * 0.25, r: 24 },
    b: { x: width * 0.82, y: height * 0.74, r: 24 }
  }];
}

export function drawObject(ctx, typeId, x, y, radius, rotation = 0, alpha = 1) {
  const object = getObjectById(typeId);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  const [c1, c2] = object.colors;
  const rg = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.1, 0, 0, radius);
  rg.addColorStop(0, lighten(c1, 24));
  rg.addColorStop(1, c1);
  ctx.fillStyle = rg;

  switch (object.id) {
    case 'football':
      drawCircle(ctx, radius, rg);
      ctx.fillStyle = c2;
      for (let i = 0; i < 6; i += 1) {
        const ang = (i / 6) * TAU;
        drawPentagon(ctx, Math.cos(ang) * radius * 0.48, Math.sin(ang) * radius * 0.48, radius * 0.22);
      }
      drawPentagon(ctx, 0, 0, radius * 0.24);
      break;
    case 'basketball':
      drawCircle(ctx, radius, rg);
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.6, radius * 0.13);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.99, -1.2, 1.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.99, 1.94, 4.34);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-radius * 0.98, 0);
      ctx.quadraticCurveTo(0, -radius * 0.28, radius * 0.98, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-radius * 0.98, 0);
      ctx.quadraticCurveTo(0, radius * 0.28, radius * 0.98, 0);
      ctx.stroke();
      break;
    case 'tennis':
      drawCircle(ctx, radius, rg);
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.4, radius * 0.14);
      ctx.beginPath();
      ctx.arc(-radius * 0.3, 0, radius * 0.8, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(radius * 0.3, 0, radius * 0.8, Math.PI - 0.9, Math.PI + 0.9);
      ctx.stroke();
      break;
    case 'volleyball':
      drawCircle(ctx, radius, rg);
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.5, radius * 0.12);
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.arc(i * radius * 0.12, -radius * 0.05, radius * 0.78, -1.1, 1.1);
        ctx.stroke();
      }
      break;
    case 'rugby':
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.12, radius * 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.2, radius * 0.1);
      ctx.beginPath();
      ctx.moveTo(-radius * 0.64, 0);
      ctx.lineTo(radius * 0.64, 0);
      for (let i = -2; i <= 2; i += 1) {
        ctx.moveTo(i * radius * 0.14, -radius * 0.17);
        ctx.lineTo(i * radius * 0.14, radius * 0.17);
      }
      ctx.stroke();
      break;
    case 'baseball':
      drawCircle(ctx, radius, rg);
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.2, radius * 0.1);
      ctx.beginPath();
      ctx.arc(-radius * 0.45, 0, radius * 0.74, -0.95, 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(radius * 0.45, 0, radius * 0.74, Math.PI - 0.95, Math.PI + 0.95);
      ctx.stroke();
      break;
    case 'bowling':
      drawCircle(ctx, radius, rg);
      ctx.fillStyle = c2;
      for (const hole of [{ x: -0.16, y: -0.18 }, { x: 0.12, y: -0.28 }, { x: 0.2, y: 0.02 }]) {
        ctx.beginPath();
        ctx.arc(radius * hole.x, radius * hole.y, radius * 0.12, 0, TAU);
        ctx.fill();
      }
      break;
    case 'pingpong':
      drawCircle(ctx, radius * 0.92, rg);
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    case 'golf':
      drawCircle(ctx, radius, rg);
      ctx.fillStyle = c2;
      for (let iy = -2; iy <= 2; iy += 1) {
        for (let ix = -2; ix <= 2; ix += 1) {
          const px = ix * radius * 0.23 + (Math.abs(iy) % 2 ? radius * 0.1 : 0);
          const py = iy * radius * 0.2;
          if (Math.hypot(px, py) < radius * 0.76) {
            ctx.beginPath();
            ctx.arc(px, py, radius * 0.05, 0, TAU);
            ctx.fill();
          }
        }
      }
      break;
    case 'hockey':
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.roundRect(-radius, -radius * 0.45, radius * 2, radius * 0.9, radius * 0.24);
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.2, radius * 0.12);
      ctx.stroke();
      break;
    case 'shuttle':
      ctx.fillStyle = '#ffffff';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * radius * 0.18, -radius * 0.9);
        ctx.lineTo(i * radius * 0.08, -radius * 0.16);
        ctx.lineTo((i + 0.1) * radius * 0.08, -radius * 0.16);
        ctx.fill();
      }
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-radius * 0.22, -radius * 0.18);
      ctx.lineTo(radius * 0.22, -radius * 0.18);
      ctx.lineTo(0, radius * 0.9);
      ctx.closePath();
      ctx.fill();
      break;
    case 'gloves':
      drawGearCircle(ctx, radius, '#16a34a', c2);
      drawGlovePair(ctx, radius, '#dcfce7', c1);
      break;
    case 'helmet':
      drawGearCircle(ctx, radius, c1, c2);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.72, Math.PI, TAU);
      ctx.lineTo(radius * 0.28, radius * 0.2);
      ctx.lineTo(-radius * 0.48, radius * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.fillRect(radius * 0.12, -radius * 0.1, radius * 0.42, radius * 0.1);
      break;
    case 'goalnet':
      drawGearCircle(ctx, radius, '#e2e8f0', c2);
      ctx.strokeStyle = c2;
      ctx.lineWidth = Math.max(1.1, radius * 0.08);
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * radius * 0.28, -radius * 0.66);
        ctx.lineTo(i * radius * 0.28, radius * 0.66);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-radius * 0.66, i * radius * 0.28);
        ctx.lineTo(radius * 0.66, i * radius * 0.28);
        ctx.stroke();
      }
      break;
    case 'target':
      drawCircle(ctx, radius, '#f8fafc');
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.66, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.16, 0, TAU);
      ctx.fill();
      break;
    case 'boxing':
      drawGearCircle(ctx, radius, c1, c2);
      drawGlovePair(ctx, radius, '#fee2e2', '#991b1b');
      break;
    case 'racket':
      drawGearCircle(ctx, radius, '#ecfdf5', c2);
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.3, radius * 0.1);
      ctx.beginPath();
      ctx.ellipse(-radius * 0.08, -radius * 0.06, radius * 0.42, radius * 0.56, 0.6, 0, TAU);
      ctx.stroke();
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-radius * 0.36, i * radius * 0.12);
        ctx.lineTo(radius * 0.18, i * radius * 0.12);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(radius * 0.22, radius * 0.22);
      ctx.lineTo(radius * 0.5, radius * 0.66);
      ctx.stroke();
      break;
    case 'bat':
      drawGearCircle(ctx, radius, '#fef3c7', c2);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.2, -radius * 0.58);
      ctx.lineTo(radius * 0.36, radius * 0.14);
      ctx.lineTo(radius * 0.1, radius * 0.34);
      ctx.lineTo(-radius * 0.44, -radius * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(radius * 0.05, radius * 0.2, radius * 0.16, radius * 0.46);
      break;
    case 'stick':
      drawGearCircle(ctx, radius, '#eff6ff', c2);
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.6, radius * 0.12);
      ctx.beginPath();
      ctx.moveTo(-radius * 0.16, -radius * 0.62);
      ctx.lineTo(radius * 0.1, radius * 0.28);
      ctx.lineTo(radius * 0.42, radius * 0.28);
      ctx.stroke();
      break;
    case 'bomb':
      drawCircle(ctx, radius, '#1f2937');
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(radius * 0.3, -radius * 0.7, radius * 0.14, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(radius * 0.1, -radius * 0.6);
      ctx.quadraticCurveTo(radius * 0.35, -radius * 0.9, radius * 0.34, -radius * 1.04);
      ctx.stroke();
      break;
    case 'rainbow': {
      const grad = ctx.createLinearGradient(-radius, -radius, radius, radius);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(0.25, '#f59e0b');
      grad.addColorStop(0.5, '#fde047');
      grad.addColorStop(0.75, '#22c55e');
      grad.addColorStop(1, '#3b82f6');
      drawCircle(ctx, radius, grad);
      break;
    }
    case 'ice':
      drawCircle(ctx, radius, rg);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, radius * 0.09);
      drawSnowflake(ctx, radius * 0.62);
      break;
    case 'fire':
      drawCircle(ctx, radius, rg);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.68);
      ctx.quadraticCurveTo(radius * 0.44, -radius * 0.18, radius * 0.24, radius * 0.52);
      ctx.quadraticCurveTo(0, radius * 0.2, -radius * 0.2, radius * 0.52);
      ctx.quadraticCurveTo(-radius * 0.4, -radius * 0.18, 0, -radius * 0.68);
      ctx.fill();
      break;
    case 'portal':
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(2.4, radius * 0.18);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.86, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.5, 0, TAU);
      ctx.stroke();
      break;
    default:
      drawCircle(ctx, radius, rg);
  }

  ctx.restore();
}

function lighten(hex, amount) {
  const normalized = hex.replace('#', '');
  const num = parseInt(normalized, 16);
  const r = clamp((num >> 16) + amount, 0, 255);
  const g = clamp(((num >> 8) & 0xff) + amount, 0, 255);
  const b = clamp((num & 0xff) + amount, 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawCircle(ctx, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = Math.max(1, radius * 0.08);
  ctx.stroke();
}

function drawPentagon(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const ang = -Math.PI / 2 + (i / 5) * TAU;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawGearCircle(ctx, radius, fill, stroke) {
  drawCircle(ctx, radius, fill);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1.2, radius * 0.1);
  ctx.stroke();
}

function drawGlovePair(ctx, radius, fill, stroke) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1, radius * 0.08);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(side * radius * 0.05 - radius * 0.24, -radius * 0.1, radius * 0.28, radius * 0.34, radius * 0.12);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(side * radius * 0.16 - radius * 0.12, -radius * 0.34, radius * 0.16, radius * 0.26, radius * 0.08);
    ctx.fill();
    ctx.stroke();
  }
}

function drawSnowflake(ctx, size) {
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i / 6) * TAU);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(0, size);
    ctx.moveTo(0, -size * 0.45);
    ctx.lineTo(size * 0.18, -size * 0.26);
    ctx.moveTo(0, -size * 0.45);
    ctx.lineTo(-size * 0.18, -size * 0.26);
    ctx.stroke();
    ctx.restore();
  }
}
