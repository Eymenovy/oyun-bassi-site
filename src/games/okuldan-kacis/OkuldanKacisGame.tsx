import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyRound, Heart, RotateCcw, Play, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const STORAGE_KEY = 'oyun_bassi_okuldan_kacis_best_v1';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: 'wall' | 'locker' | 'desk';
}

interface Guard {
  x: number;
  y: number;
  angle: number;
  speed: number;
  waypoints: Array<{ x: number; y: number }>;
  wpIndex: number;
  visionRange: number;
  visionAngle: number;
  alert: number; // 0..1
}

interface KeyItem {
  x: number;
  y: number;
  collected: boolean;
}

interface BestRecord {
  bestFloor: number;
  bestTimeSec: number | null;
}

interface LevelData {
  walls: Rect[];
  guards: Guard[];
  keys: KeyItem[];
  playerStart: { x: number; y: number };
  exit: Rect;
}

const WORLD_W = 860;
const WORLD_H = 520;
const PLAYER_R = 13;
const GUARD_R = 14;

function loadBest(): BestRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestFloor: 1, bestTimeSec: null };
    const parsed = JSON.parse(raw) as Partial<BestRecord>;
    return {
      bestFloor: typeof parsed.bestFloor === 'number' ? parsed.bestFloor : 1,
      bestTimeSec: typeof parsed.bestTimeSec === 'number' ? parsed.bestTimeSec : null,
    };
  } catch {
    return { bestFloor: 1, bestTimeSec: null };
  }
}

function saveBest(rec: BestRecord) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}

function buildLevel(floor: number): LevelData {
  const outerWalls: Rect[] = [
    { x: 0, y: 0, w: WORLD_W, h: 18, kind: 'wall' },
    { x: 0, y: WORLD_H - 18, w: WORLD_W, h: 18, kind: 'wall' },
    { x: 0, y: 0, w: 18, h: WORLD_H, kind: 'wall' },
    { x: WORLD_W - 18, y: 0, w: 18, h: WORLD_H, kind: 'wall' },
  ];

  const speedScale = 1 + Math.min(floor - 1, 5) * 0.14;
  const rangeScale = Math.min(180 + (floor - 1) * 14, 240);

  if (floor % 3 === 1) {
    return {
      walls: [
        ...outerWalls,
        { x: 150, y: 18, w: 32, h: 190, kind: 'locker' },
        { x: 150, y: 310, w: 32, h: 192, kind: 'locker' },
        { x: 310, y: 140, w: 120, h: 36, kind: 'desk' },
        { x: 310, y: 344, w: 120, h: 36, kind: 'desk' },
        { x: 520, y: 18, w: 32, h: 165, kind: 'locker' },
        { x: 520, y: 265, w: 32, h: 140, kind: 'locker' },
        { x: 665, y: 165, w: 80, h: 38, kind: 'desk' },
        { x: 665, y: 335, w: 80, h: 38, kind: 'desk' },
      ],
      playerStart: { x: 76, y: 260 },
      exit: { x: WORLD_W - 52, y: 215, w: 34, h: 90 },
      keys: [
        { x: 255, y: 74, collected: false },
        { x: 425, y: 455, collected: false },
        { x: 615, y: 92, collected: false },
      ],
      guards: [
        {
          x: 250,
          y: 260,
          angle: 0,
          speed: 78 * speedScale,
          waypoints: [
            { x: 245, y: 90 },
            { x: 245, y: 430 },
          ],
          wpIndex: 1,
          visionRange: rangeScale,
          visionAngle: 0.62,
          alert: 0,
        },
        {
          x: 465,
          y: 260,
          angle: -Math.PI / 2,
          speed: 88 * speedScale,
          waypoints: [
            { x: 472, y: 80 },
            { x: 472, y: 430 },
            { x: 605, y: 430 },
            { x: 605, y: 225 },
          ],
          wpIndex: 0,
          visionRange: rangeScale,
          visionAngle: 0.58,
          alert: 0,
        },
        {
          x: 760,
          y: 120,
          angle: Math.PI / 2,
          speed: 72 * speedScale,
          waypoints: [
            { x: 775, y: 86 },
            { x: 775, y: 438 },
          ],
          wpIndex: 1,
          visionRange: rangeScale - 10,
          visionAngle: 0.64,
          alert: 0,
        },
      ],
    };
  }

  if (floor % 3 === 2) {
    return {
      walls: [
        ...outerWalls,
        { x: 140, y: 120, w: 34, h: 280, kind: 'locker' },
        { x: 270, y: 18, w: 32, h: 150, kind: 'locker' },
        { x: 270, y: 240, w: 145, h: 36, kind: 'desk' },
        { x: 410, y: 350, w: 32, h: 152, kind: 'locker' },
        { x: 510, y: 120, w: 120, h: 36, kind: 'desk' },
        { x: 510, y: 260, w: 34, h: 150, kind: 'locker' },
        { x: 690, y: 18, w: 32, h: 190, kind: 'locker' },
        { x: 690, y: 320, w: 32, h: 182, kind: 'locker' },
      ],
      playerStart: { x: 72, y: 448 },
      exit: { x: WORLD_W - 52, y: 215, w: 34, h: 90 },
      keys: [
        { x: 76, y: 74, collected: false },
        { x: 350, y: 445, collected: false },
        { x: 615, y: 78, collected: false },
      ],
      guards: [
        {
          x: 215,
          y: 360,
          angle: -Math.PI / 2,
          speed: 88 * speedScale,
          waypoints: [
            { x: 215, y: 80 },
            { x: 215, y: 430 },
            { x: 345, y: 430 },
            { x: 345, y: 330 },
          ],
          wpIndex: 0,
          visionRange: rangeScale,
          visionAngle: 0.62,
          alert: 0,
        },
        {
          x: 455,
          y: 195,
          angle: 0,
          speed: 96 * speedScale,
          waypoints: [
            { x: 360, y: 195 },
            { x: 635, y: 195 },
            { x: 635, y: 80 },
            { x: 455, y: 80 },
          ],
          wpIndex: 1,
          visionRange: rangeScale,
          visionAngle: 0.58,
          alert: 0,
        },
        {
          x: 615,
          y: 430,
          angle: -Math.PI / 2,
          speed: 84 * speedScale,
          waypoints: [
            { x: 615, y: 440 },
            { x: 615, y: 260 },
            { x: 780, y: 260 },
            { x: 780, y: 440 },
          ],
          wpIndex: 1,
          visionRange: rangeScale - 8,
          visionAngle: 0.6,
          alert: 0,
        },
      ],
    };
  }

  return {
    walls: [
      ...outerWalls,
      { x: 165, y: 85, w: 96, h: 36, kind: 'desk' },
      { x: 165, y: 245, w: 96, h: 36, kind: 'desk' },
      { x: 165, y: 400, w: 96, h: 36, kind: 'desk' },
      { x: 355, y: 18, w: 32, h: 170, kind: 'locker' },
      { x: 355, y: 315, w: 32, h: 187, kind: 'locker' },
      { x: 475, y: 160, w: 120, h: 36, kind: 'desk' },
      { x: 475, y: 325, w: 120, h: 36, kind: 'desk' },
      { x: 675, y: 115, w: 34, h: 290, kind: 'locker' },
    ],
    playerStart: { x: 76, y: 260 },
    exit: { x: WORLD_W - 52, y: 215, w: 34, h: 90 },
    keys: [
      { x: 212, y: 52, collected: false },
      { x: 535, y: 260, collected: false },
      { x: 782, y: 448, collected: false },
    ],
    guards: [
      {
        x: 310,
        y: 120,
        angle: Math.PI / 2,
        speed: 98 * speedScale,
        waypoints: [
          { x: 310, y: 65 },
          { x: 310, y: 455 },
        ],
        wpIndex: 1,
        visionRange: rangeScale,
        visionAngle: 0.62,
        alert: 0,
      },
      {
        x: 430,
        y: 440,
        angle: -Math.PI / 2,
        speed: 102 * speedScale,
        waypoints: [
          { x: 430, y: 80 },
          { x: 635, y: 80 },
          { x: 635, y: 440 },
          { x: 430, y: 440 },
        ],
        wpIndex: 0,
        visionRange: rangeScale,
        visionAngle: 0.6,
        alert: 0,
      },
      {
        x: 780,
        y: 80,
        angle: Math.PI / 2,
        speed: 92 * speedScale,
        waypoints: [
          { x: 775, y: 68 },
          { x: 775, y: 455 },
        ],
        wpIndex: 1,
        visionRange: rangeScale,
        visionAngle: 0.66,
        alert: 0,
      },
    ],
  };
}

function circleRectResolve(cx: number, cy: number, r: number, rect: Rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return { x: cx, y: cy };
  if (distSq === 0) {
    const left = Math.abs(cx - rect.x);
    const right = Math.abs(rect.x + rect.w - cx);
    const top = Math.abs(cy - rect.y);
    const bottom = Math.abs(rect.y + rect.h - cy);
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { x: rect.x - r, y: cy };
    if (m === right) return { x: rect.x + rect.w + r, y: cy };
    if (m === top) return { x: cx, y: rect.y - r };
    return { x: cx, y: rect.y + rect.h + r };
  }
  const dist = Math.sqrt(distSq);
  const push = r - dist;
  return { x: cx + (dx / dist) * push, y: cy + (dy / dist) * push };
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: Rect
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - rect.x],
    [dx, rect.x + rect.w - x1],
    [-dy, y1 - rect.y],
    [dy, rect.y + rect.h - y1],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function OkuldanKacisGame({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const dpadRef = useRef({ up: false, down: false, left: false, right: false });

  const [phase, setPhase] = useState<'menu' | 'playing' | 'caught' | 'gameover'>('menu');
  const [floor, setFloor] = useState(1);
  const [hearts, setHearts] = useState(3);
  const [keysFound, setKeysFound] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [best, setBest] = useState<BestRecord>(() => loadBest());
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: 'menu' as 'menu' | 'playing' | 'caught' | 'gameover',
    floor: 1,
    hearts: 3,
    elapsed: 0,
    level: buildLevel(1),
    player: { x: 76, y: 260, vx: 0, vy: 0, invuln: 0 },
    flashRed: 0,
  });

  const startRun = useCallback(() => {
    const level = buildLevel(1);
    stateRef.current = {
      phase: 'playing',
      floor: 1,
      hearts: 3,
      elapsed: 0,
      level,
      player: { x: level.playerStart.x, y: level.playerStart.y, vx: 0, vy: 0, invuln: 1.0 },
      flashRed: 0,
    };
    setFloor(1);
    setHearts(3);
    setKeysFound(0);
    setElapsed(0);
    setBanner('3 anahtarı topla ve çıkışa ulaş');
    setPhase('playing');
    sfx.click();
    setTimeout(() => setBanner(null), 2200);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysHeldRef.current.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();
    let hudTick = 0;

    const hasLineOfSight = (x1: number, y1: number, x2: number, y2: number, walls: Rect[]) => {
      for (const w of walls) {
        if (segmentIntersectsRect(x1, y1, x2, y2, w)) return false;
      }
      return true;
    };

    const castRay = (ox: number, oy: number, angle: number, maxDist: number, walls: Rect[]) => {
      const step = 10;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (let d = step; d <= maxDist; d += step) {
        const px = ox + dx * d;
        const py = oy + dy * d;
        for (const w of walls) {
          if (px >= w.x && px <= w.x + w.w && py >= w.y && py <= w.y + w.h) {
            return { x: px, y: py };
          }
        }
      }
      return { x: ox + dx * maxDist, y: oy + dy * maxDist };
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      if (st.phase === 'playing') {
        st.elapsed += dt;
        if (st.player.invuln > 0) st.player.invuln = Math.max(0, st.player.invuln - dt);
        if (st.flashRed > 0) st.flashRed = Math.max(0, st.flashRed - dt * 2.2);

        const held = keysHeldRef.current;
        const dp = dpadRef.current;
        let ix = 0;
        let iy = 0;
        if (held.has('arrowleft') || held.has('a') || dp.left) ix -= 1;
        if (held.has('arrowright') || held.has('d') || dp.right) ix += 1;
        if (held.has('arrowup') || held.has('w') || dp.up) iy -= 1;
        if (held.has('arrowdown') || held.has('s') || dp.down) iy += 1;
        if (ix !== 0 || iy !== 0) {
          const len = Math.hypot(ix, iy);
          ix /= len;
          iy /= len;
        }
        const moveSpeed = 205;
        st.player.x += ix * moveSpeed * dt;
        st.player.y += iy * moveSpeed * dt;
        for (const w of st.level.walls) {
          const res = circleRectResolve(st.player.x, st.player.y, PLAYER_R, w);
          st.player.x = res.x;
          st.player.y = res.y;
        }

        // Collect keys
        let collectedNow = 0;
        for (const k of st.level.keys) {
          if (!k.collected && Math.hypot(st.player.x - k.x, st.player.y - k.y) < PLAYER_R + 15) {
            k.collected = true;
            sfx.coin();
            collectedNow++;
          }
        }
        const totalCollected = st.level.keys.filter((k) => k.collected).length;
        if (collectedNow > 0) {
          setKeysFound(totalCollected);
          if (totalCollected === st.level.keys.length) {
            setBanner('Çıkış kapısı açıldı!');
            setTimeout(() => setBanner(null), 1800);
          }
        }

        // Update guards
        for (const g of st.level.guards) {
          const target = g.waypoints[g.wpIndex];
          const dx = target.x - g.x;
          const dy = target.y - g.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 6) {
            g.wpIndex = (g.wpIndex + 1) % g.waypoints.length;
          } else {
            const desiredAngle = Math.atan2(dy, dx);
            const turn = angleDiff(desiredAngle, g.angle);
            g.angle += turn * Math.min(1, dt * 6);
            g.x += (dx / dist) * g.speed * dt;
            g.y += (dy / dist) * g.speed * dt;
          }

          // Check player visibility
          const pdx = st.player.x - g.x;
          const pdy = st.player.y - g.y;
          const pdist = Math.hypot(pdx, pdy);
          let sees = false;
          if (pdist < g.visionRange) {
            const pAngle = Math.atan2(pdy, pdx);
            if (Math.abs(angleDiff(pAngle, g.angle)) < g.visionAngle * 0.5) {
              sees = hasLineOfSight(g.x, g.y, st.player.x, st.player.y, st.level.walls);
            }
          }
          if (pdist < PLAYER_R + GUARD_R + 4) {
            sees = true;
          }

          if (sees && st.player.invuln <= 0) {
            g.alert = Math.min(1, g.alert + dt * 2.8);
            if (g.alert >= 0.85 || pdist < PLAYER_R + GUARD_R + 4) {
              sfx.hit();
              st.hearts -= 1;
              st.flashRed = 1;
              g.alert = 0;
              setHearts(st.hearts);
              if (st.hearts <= 0) {
                st.phase = 'gameover';
                setPhase('gameover');
                const nextBest: BestRecord = {
                  bestFloor: Math.max(loadBest().bestFloor, st.floor),
                  bestTimeSec: loadBest().bestTimeSec,
                };
                saveBest(nextBest);
                setBest(nextBest);
              } else {
                st.player.x = st.level.playerStart.x;
                st.player.y = st.level.playerStart.y;
                st.player.invuln = 1.6;
                setBanner('Yakalandın! Dolapların arkasına saklan');
                setTimeout(() => setBanner(null), 1600);
              }
            }
          } else {
            g.alert = Math.max(0, g.alert - dt * 1.4);
          }
        }

        // Check exit
        if (totalCollected === st.level.keys.length) {
          const ex = st.level.exit;
          if (
            st.player.x + PLAYER_R > ex.x &&
            st.player.x - PLAYER_R < ex.x + ex.w &&
            st.player.y + PLAYER_R > ex.y &&
            st.player.y - PLAYER_R < ex.y + ex.h
          ) {
            sfx.success();
            const nextFloor = st.floor + 1;
            const prevBest = loadBest();
            const updatedBest: BestRecord = {
              bestFloor: Math.max(prevBest.bestFloor, nextFloor),
              bestTimeSec:
                prevBest.bestTimeSec === null
                  ? Math.round(st.elapsed)
                  : Math.min(prevBest.bestTimeSec, Math.round(st.elapsed)),
            };
            saveBest(updatedBest);
            setBest(updatedBest);

            const lvl = buildLevel(nextFloor);
            st.floor = nextFloor;
            st.level = lvl;
            st.player = { x: lvl.playerStart.x, y: lvl.playerStart.y, vx: 0, vy: 0, invuln: 1.1 };
            setFloor(nextFloor);
            setKeysFound(0);
            setBanner(`Kat ${nextFloor} · Nöbetçiler hızlandı!`);
            setTimeout(() => setBanner(null), 1900);
          }
        }

        hudTick += dt;
        if (hudTick > 0.15) {
          hudTick = 0;
          setElapsed(Math.floor(st.elapsed));
        }
      }

      // Draw warm golden-afternoon school corridor
      ctx.fillStyle = '#d9c5a0';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Subtle ceramic floor tiles
      ctx.strokeStyle = 'rgba(120, 92, 54, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x < WORLD_W; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
        ctx.stroke();
      }
      for (let y = 0; y < WORLD_H; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
        ctx.stroke();
      }

      // Sunbeam wash from top-left windows
      const sunGrad = ctx.createLinearGradient(0, 0, WORLD_W * 0.75, WORLD_H);
      sunGrad.addColorStop(0, 'rgba(255, 226, 150, 0.34)');
      sunGrad.addColorStop(0.55, 'rgba(255, 200, 120, 0.08)');
      sunGrad.addColorStop(1, 'rgba(40, 28, 18, 0.22)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Guard flashlight vision cones (raycast against walls)
      for (const g of st.level.guards) {
        const rays = 26;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        for (let i = 0; i <= rays; i++) {
          const a = g.angle - g.visionAngle * 0.5 + (g.visionAngle * i) / rays;
          const pt = castRay(g.x, g.y, a, g.visionRange, st.level.walls);
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        const coneGrad = ctx.createRadialGradient(g.x, g.y, 12, g.x, g.y, g.visionRange);
        if (g.alert > 0.2) {
          coneGrad.addColorStop(0, `rgba(239, 68, 68, ${0.42 + g.alert * 0.2})`);
          coneGrad.addColorStop(1, 'rgba(239, 68, 68, 0.05)');
        } else {
          coneGrad.addColorStop(0, 'rgba(255, 240, 165, 0.45)');
          coneGrad.addColorStop(1, 'rgba(255, 224, 130, 0.04)');
        }
        ctx.fillStyle = coneGrad;
        ctx.fill();
        ctx.restore();
      }

      // Exit door
      const allKeys = st.level.keys.every((k) => k.collected);
      const ex = st.level.exit;
      ctx.fillStyle = allKeys ? '#16a34a' : '#52525b';
      ctx.fillRect(ex.x, ex.y, ex.w, ex.h);
      ctx.strokeStyle = allKeys ? '#86efac' : '#71717a';
      ctx.lineWidth = 3;
      ctx.strokeRect(ex.x, ex.y, ex.w, ex.h);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(ex.x + ex.w / 2, ex.y + ex.h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(allKeys ? 'ÇIKIŞ' : 'KİLİTLİ', 0, 4);
      ctx.restore();

      // Walls, lockers & desks
      for (const w of st.level.walls) {
        // soft contact shadow
        ctx.fillStyle = 'rgba(30, 22, 12, 0.22)';
        ctx.fillRect(w.x + 4, w.y + 5, w.w, w.h);

        if (w.kind === 'locker') {
          ctx.fillStyle = '#334e68';
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = '#1f3347';
          ctx.lineWidth = 2;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
          // locker vents
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.5;
          for (let ly = w.y + 18; ly < w.y + w.h - 14; ly += 32) {
            ctx.beginPath();
            ctx.moveTo(w.x + 7, ly);
            ctx.lineTo(w.x + w.w - 7, ly);
            ctx.stroke();
          }
        } else if (w.kind === 'desk') {
          ctx.fillStyle = '#8b5e34';
          ctx.fillRect(w.x, w.y, w.w, w.h);
          ctx.strokeStyle = '#5c3c1e';
          ctx.lineWidth = 2;
          ctx.strokeRect(w.x, w.y, w.w, w.h);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(w.x + 4, w.y + 4, w.w - 8, 6);
        } else {
          ctx.fillStyle = '#40342a';
          ctx.fillRect(w.x, w.y, w.w, w.h);
        }
      }

      // Golden keys
      const pulse = Math.sin(now * 0.005) * 3;
      for (const k of st.level.keys) {
        if (k.collected) continue;
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 18 + pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.fillStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(-5, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(1, 0);
        ctx.lineTo(11, 0);
        ctx.moveTo(8, 0);
        ctx.lineTo(8, 4);
        ctx.moveTo(11, 0);
        ctx.lineTo(11, 4);
        ctx.stroke();
        ctx.restore();
      }

      // Guards (patrolling teachers)
      for (const g of st.level.guards) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(2, 3, GUARD_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = g.alert > 0.25 ? '#dc2626' : '#7c2d12';
        ctx.beginPath();
        ctx.arc(0, 0, GUARD_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fed7aa';
        ctx.lineWidth = 2;
        ctx.stroke();
        // flashlight tip
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(GUARD_R - 4, -3, 7, 6);
        ctx.restore();

        if (g.alert > 0.2) {
          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 20px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', g.x, g.y - 20);
        }
      }

      // Player student
      const blink = st.player.invuln > 0 && Math.floor(now / 120) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(st.player.x, st.player.y);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(2, 3, PLAYER_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(0, -1, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (st.flashRed > 0.01) {
        ctx.fillStyle = `rgba(220, 38, 38, ${st.flashRed * 0.35})`;
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const bindPad = (dir: 'up' | 'down' | 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      dpadRef.current[dir] = true;
    },
    onPointerUp: () => {
      dpadRef.current[dir] = false;
    },
    onPointerLeave: () => {
      dpadRef.current[dir] = false;
    },
    onPointerCancel: () => {
      dpadRef.current[dir] = false;
    },
  });

  return (
    <GameShell
      title="Okuldan Kaçış"
      subtitle="Nöbetçi ışığından saklan · 3 anahtarı topla · Çıkışa ulaş"
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums pr-1">
          <span className="text-[#fde047] flex items-center gap-1 font-semibold">
            <KeyRound className="w-3.5 h-3.5" />
            {keysFound}/3
          </span>
          <span className="text-[#cbd5e1] hidden sm:inline">Kat {floor}</span>
          <span className="flex items-center gap-0.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${i < hearts ? 'text-[#f87171]' : 'text-[#334155]'}`}
                fill={i < hearts ? 'currentColor' : 'none'}
              />
            ))}
          </span>
        </div>
      }
    >
      <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-5 gap-3 bg-[#100d0a]">
        <div className="w-full max-w-[880px] flex items-center justify-between text-xs text-[#cbbca6] px-1 tabular-nums">
          <span>
            Kat <strong className="text-[#fef3c7]">{floor}</strong> · Süre{' '}
            <strong className="text-[#fef3c7]">{elapsed}s</strong>
          </span>
          <span>
            Rekor: Kat {best.bestFloor}
            {best.bestTimeSec !== null ? ` · En Hızlı ${best.bestTimeSec}s` : ''}
          </span>
        </div>

        <div className="relative w-full max-w-[880px] aspect-[860/520] rounded-2xl overflow-hidden border border-[#3d3126] shadow-2xl bg-[#d9c5a0]">
          <canvas
            ref={canvasRef}
            width={WORLD_W}
            height={WORLD_H}
            className="w-full h-full block"
          />

          {banner && phase === 'playing' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl bg-[#1a140f]/90 text-[#fef3c7] text-xs sm:text-sm font-medium border border-[#4a3b2c] pointer-events-none whitespace-nowrap">
              {banner}
            </div>
          )}

          {phase === 'menu' && (
            <div className="absolute inset-0 bg-[#140f0b]/78 flex flex-col items-center justify-center text-center p-6 gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#f59e0b]/20 border border-[#f59e0b]/50 flex items-center justify-center">
                <KeyRound className="w-6 h-6 text-[#fde047]" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#fef3c7]">
                  Okuldan Kaçış
                </h3>
                <p className="text-sm text-[#e2d4bf]">
                  Dolap ve sıraların arkasına gizlenerek nöbetçi öğretmenlerin el fenerinden kaç, 3
                  altın anahtarı toplayıp yeşil çıkış kapısından sıradaki kata geç.
                </p>
              </div>
              <button
                type="button"
                onClick={startRun}
                className="min-h-[46px] px-7 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#1a1206] font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                Kaçışı Başlat
              </button>
              <p className="text-xs text-[#cbbca6]">WASD / Ok Tuşları · Mobilde alt yön tuşları</p>
            </div>
          )}

          {phase === 'gameover' && (
            <div className="absolute inset-0 bg-[#1a0d0d]/85 flex flex-col items-center justify-center text-center p-6 gap-4">
              <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#fca5a5]">
                Müdürün Odasına Düştün!
              </h3>
              <p className="text-sm text-[#e2d4bf] tabular-nums">
                Ulaşılan kat: <strong className="text-white">{floor}</strong> · Toplam süre:{' '}
                <strong className="text-white">{elapsed}s</strong>
              </p>
              <button
                type="button"
                onClick={startRun}
                className="min-h-[46px] px-7 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Tekrar Dene
              </button>
            </div>
          )}
        </div>

        {/* Mobile Touch D-Pad */}
        <div className="md:hidden grid grid-cols-3 gap-1.5 pt-1" aria-label="Dokunmatik yön tuşları">
          <div />
          <button
            type="button"
            {...bindPad('up')}
            aria-label="Yukarı"
            className="w-12 h-12 rounded-xl bg-[#1e1915] active:bg-[#3a2f25] border border-[#3d3126] flex items-center justify-center touch-none"
          >
            <ArrowUp className="w-5 h-5 text-[#fef3c7]" />
          </button>
          <div />
          <button
            type="button"
            {...bindPad('left')}
            aria-label="Sol"
            className="w-12 h-12 rounded-xl bg-[#1e1915] active:bg-[#3a2f25] border border-[#3d3126] flex items-center justify-center touch-none"
          >
            <ArrowLeft className="w-5 h-5 text-[#fef3c7]" />
          </button>
          <button
            type="button"
            {...bindPad('down')}
            aria-label="Aşağı"
            className="w-12 h-12 rounded-xl bg-[#1e1915] active:bg-[#3a2f25] border border-[#3d3126] flex items-center justify-center touch-none"
          >
            <ArrowDown className="w-5 h-5 text-[#fef3c7]" />
          </button>
          <button
            type="button"
            {...bindPad('right')}
            aria-label="Sağ"
            className="w-12 h-12 rounded-xl bg-[#1e1915] active:bg-[#3a2f25] border border-[#3d3126] flex items-center justify-center touch-none"
          >
            <ArrowRight className="w-5 h-5 text-[#fef3c7]" />
          </button>
        </div>
      </div>
    </GameShell>
  );
}
