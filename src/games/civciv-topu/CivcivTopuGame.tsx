import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Play, RotateCcw, Sparkles, Trophy, ArrowLeft, ArrowRight } from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const STORAGE_KEY = 'oyun_bassi_civciv_topu_best_v1';

const WORLD_W = 600;
const WORLD_H = 680;
const BRICK_COLS = 8;
const BRICK_W = 62;
const BRICK_H = 26;
const BRICK_GAP = 6;
const BRICK_OFFSET_X = (WORLD_W - (BRICK_COLS * BRICK_W + (BRICK_COLS - 1) * BRICK_GAP)) / 2;
const BRICK_OFFSET_Y = 76;
const PADDLE_Y = WORLD_H - 58;
const PADDLE_H = 18;
const BALL_R = 13;

type PowerKind = 'multi' | 'wide' | 'fire' | 'life';

interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  shade: string;
  isEgg: boolean;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  trail: Array<{ x: number; y: number }>;
}

interface PowerDrop {
  x: number;
  y: number;
  vy: number;
  kind: PowerKind;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  life: number;
  text: string;
  color: string;
}

interface BestRecord {
  bestScore: number;
  bestLevel: number;
}

const BRICK_PALETTE: Record<string, { color: string; shade: string }> = {
  R: { color: '#fb7185', shade: '#be123c' }, // Strawberry
  O: { color: '#fb923c', shade: '#c2410c' }, // Tangerine
  Y: { color: '#facc15', shade: '#a16207' }, // Honey
  G: { color: '#4ade80', shade: '#15803d' }, // Meadow mint
  B: { color: '#38bdf8', shade: '#0369a1' }, // Sky
  P: { color: '#e879f9', shade: '#a21caf' }, // Berry
  S: { color: '#94a3b8', shade: '#334155' }, // Tough stone (3 hp)
  E: { color: '#fde047', shade: '#d97706' }, // Golden Egg
};

// Legend: '.' empty, R/G/B/P = 1hp, O/Y = 2hp, S = 3hp, E = Golden Egg (powerup!)
const LEVEL_PATTERNS: string[][] = [
  [
    '.BGGGB..',
    'BOEOEOOB',
    'RRYYYYRR',
    '.BBBBBB.',
    '.GGGGGG.',
  ],
  [
    'E.R..R.E',
    'PBYOOYBP',
    'GGRYYRGG',
    'BBOEEOBB',
    '.PPRRPP.',
    '..GGGG..',
  ],
  [
    'SSB..BSS',
    'SEO..OES',
    'RRYGGYRR',
    'BBOEEOBB',
    'PPYYYYPP',
    '.GGGGGG.',
  ],
  [
    '.RR..RR.',
    'REERRERR',
    'OYYYYYYO',
    '.GEBBEG.',
    '..PBBP..',
    '...YY...',
  ],
  [
    '...EE...',
    '..SBBBS.',
    '.RROOOR.',
    'GGYEEYGG',
    'PPRBBBRP',
    '.OYYYYO.',
    '..S..S..',
  ],
  [
    'E..EE..E',
    'SSYYYYSS',
    'OORBBROO',
    'PPGEGGPP',
    'BBOOOOBB',
    'GRYEEYRG',
    '.SSSSSS.',
  ],
];

function loadBest(): BestRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestLevel: 1 };
    const parsed = JSON.parse(raw) as Partial<BestRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestLevel: typeof parsed.bestLevel === 'number' ? parsed.bestLevel : 1,
    };
  } catch {
    return { bestScore: 0, bestLevel: 1 };
  }
}

function saveBest(rec: BestRecord) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}

function buildLevelBricks(level: number): Brick[] {
  const pattern = LEVEL_PATTERNS[(level - 1) % LEVEL_PATTERNS.length];
  const cycleBonus = Math.floor((level - 1) / LEVEL_PATTERNS.length);
  const bricks: Brick[] = [];
  let id = 1;

  for (let r = 0; r < pattern.length; r++) {
    const row = pattern[r];
    for (let c = 0; c < BRICK_COLS; c++) {
      const ch = row[c] || '.';
      if (ch === '.') continue;
      const pal = BRICK_PALETTE[ch] ?? BRICK_PALETTE.B;
      const isEgg = ch === 'E';
      const baseHp = ch === 'S' ? 3 : ch === 'O' || ch === 'Y' ? 2 : 1;
      const hp = isEgg ? 1 : Math.min(4, baseHp + (cycleBonus > 0 && baseHp < 3 ? 1 : 0));
      bricks.push({
        id: id++,
        x: BRICK_OFFSET_X + c * (BRICK_W + BRICK_GAP),
        y: BRICK_OFFSET_Y + r * (BRICK_H + BRICK_GAP),
        w: BRICK_W,
        h: BRICK_H,
        hp,
        maxHp: hp,
        color: pal.color,
        shade: pal.shade,
        isEgg,
      });
    }
  }
  return bricks;
}

export function CivcivTopuGame({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef({ left: false, right: false });

  const [phase, setPhase] = useState<'menu' | 'playing' | 'levelclear' | 'gameover'>('menu');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [best, setBest] = useState<BestRecord>(() => loadBest());
  const [activeBuffs, setActiveBuffs] = useState<{ wide: boolean; fire: boolean }>({
    wide: false,
    fire: false,
  });

  const stateRef = useRef({
    phase: 'menu' as 'menu' | 'playing' | 'levelclear' | 'gameover',
    score: 0,
    lives: 3,
    level: 1,
    combo: 0,
    paddleX: WORLD_W / 2,
    paddleW: 112,
    wideTimer: 0,
    fireTimer: 0,
    shake: 0,
    bricks: buildLevelBricks(1),
    balls: [{ x: WORLD_W / 2, y: PADDLE_Y - BALL_R - 2, vx: 0, vy: 0, stuck: true, trail: [] }] as Ball[],
    drops: [] as PowerDrop[],
    particles: [] as Particle[],
    texts: [] as FloatingText[],
    clouds: [
      { x: 90, y: 80, s: 1.0, spd: 14 },
      { x: 340, y: 120, s: 0.78, spd: 10 },
      { x: 510, y: 65, s: 0.9, spd: 12 },
    ],
  });

  const persistBest = useCallback((newScore: number, newLevel: number) => {
    const prev = loadBest();
    const next: BestRecord = {
      bestScore: Math.max(prev.bestScore, newScore),
      bestLevel: Math.max(prev.bestLevel, newLevel),
    };
    if (next.bestScore !== prev.bestScore || next.bestLevel !== prev.bestLevel) {
      saveBest(next);
      setBest(next);
    }
  }, []);

  const resetBallOnPaddle = useCallback(() => {
    const st = stateRef.current;
    st.balls = [
      {
        x: st.paddleX,
        y: PADDLE_Y - BALL_R - 2,
        vx: 0,
        vy: 0,
        stuck: true,
        trail: [],
      },
    ];
    st.combo = 0;
  }, []);

  const launchStuckBalls = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    let launched = false;
    const baseSpeed = Math.min(540, 395 + (st.level - 1) * 20);
    for (const b of st.balls) {
      if (b.stuck) {
        b.stuck = false;
        const spread = (Math.random() - 0.5) * 0.55;
        b.vx = Math.sin(spread) * baseSpeed;
        b.vy = -Math.cos(spread) * baseSpeed;
        launched = true;
      }
    }
    if (launched) sfx.jump();
  }, []);

  const startGame = useCallback(() => {
    const st = stateRef.current;
    st.phase = 'playing';
    st.score = 0;
    st.lives = 3;
    st.level = 1;
    st.combo = 0;
    st.paddleX = WORLD_W / 2;
    st.paddleW = 112;
    st.wideTimer = 0;
    st.fireTimer = 0;
    st.shake = 0;
    st.drops = [];
    st.particles = [];
    st.texts = [];
    st.bricks = buildLevelBricks(1);
    resetBallOnPaddle();
    setScore(0);
    setLives(3);
    setLevel(1);
    setActiveBuffs({ wide: false, fire: false });
    setPhase('playing');
    sfx.click();
  }, [resetBallOnPaddle]);

  const startNextLevel = useCallback(() => {
    const st = stateRef.current;
    const nextLvl = st.level + 1;
    st.level = nextLvl;
    st.phase = 'playing';
    st.drops = [];
    st.wideTimer = Math.max(st.wideTimer, 0);
    st.fireTimer = 0;
    st.bricks = buildLevelBricks(nextLvl);
    resetBallOnPaddle();
    persistBest(st.score, nextLvl);
    setLevel(nextLvl);
    setPhase('playing');
    sfx.success();
  }, [persistBest, resetBallOnPaddle]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (k === 'arrowright' || k === 'd') {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (k === ' ' || k === 'arrowup' || k === 'w' || k === 'enter') {
        e.preventDefault();
        if (stateRef.current.phase === 'playing') launchStuckBalls();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keysRef.current.left = false;
      else if (k === 'arrowright' || k === 'd') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [launchStuckBalls]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();
    let buffSyncTick = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 12) => {
      const st = stateRef.current;
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 65 + Math.random() * 195;
        st.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 30,
          size: 3 + Math.random() * 4,
          life: 0.38 + Math.random() * 0.25,
          color,
        });
      }
    };

    const addText = (x: number, y: number, text: string, color = '#1f242d') => {
      stateRef.current.texts.push({ x, y, vy: -52, life: 0.85, text, color });
    };

    const maybeDropPower = (x: number, y: number, guaranteed: boolean) => {
      if (!guaranteed && Math.random() > 0.22) return;
      const r = Math.random();
      let kind: PowerKind = 'multi';
      if (r < 0.36) kind = 'multi';
      else if (r < 0.66) kind = 'wide';
      else if (r < 0.88) kind = 'fire';
      else kind = 'life';
      stateRef.current.drops.push({ x, y, vy: 165, kind });
    };

    const drawChickBall = (b: Ball, isFire: boolean, timeSec: number) => {
      // Sparkle motion trail
      for (let i = 0; i < b.trail.length; i++) {
        const t = b.trail[i];
        const frac = (i + 1) / b.trail.length;
        ctx.fillStyle = isFire
          ? `rgba(251, 146, 60, ${frac * 0.42})`
          : `rgba(250, 204, 21, ${frac * 0.36})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, BALL_R * (0.35 + frac * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(b.x, b.y);
      const tilt = b.stuck ? 0 : Math.max(-0.35, Math.min(0.35, b.vx * 0.0008));
      ctx.rotate(tilt);

      // Fire aura when super-ball active
      if (isFire) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, BALL_R + 6 + Math.sin(timeSec * 18) * 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny wings
      const flap = Math.sin(timeSec * 16) * 2.5;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-BALL_R - 1, 2 + flap, 5, 3.2, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(BALL_R + 1, 2 + flap, 5, 3.2, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fluffy chick body
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = isFire ? '#ea580c' : '#ca8a04';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Mini aviator goggles
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-BALL_R + 1, -5);
      ctx.lineTo(BALL_R - 1, -5);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-4.5, -5.5, 4, 0, Math.PI * 2);
      ctx.arc(4.5, -5.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(-5.6, -6.8, 1.3, 0, Math.PI * 2);
      ctx.arc(3.4, -6.8, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheeks & beak
      ctx.fillStyle = 'rgba(251, 113, 133, 0.52)';
      ctx.beginPath();
      ctx.ellipse(-6.8, 2.5, 2.6, 1.6, 0, 0, Math.PI * 2);
      ctx.ellipse(6.8, 2.5, 2.6, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-3.2, 2.5);
      ctx.lineTo(3.2, 2.5);
      ctx.lineTo(0, 6.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawPaddle = (px: number, pw: number, isWide: boolean) => {
      const x = px - pw / 2;
      // Soft ground shadow
      ctx.fillStyle = 'rgba(20, 83, 45, 0.25)';
      ctx.beginPath();
      ctx.roundRect(x + 2, PADDLE_Y + 8, pw, PADDLE_H, 10);
      ctx.fill();

      // Woven honey-wood basket paddle
      const grad = ctx.createLinearGradient(x, PADDLE_Y, x, PADDLE_Y + PADDLE_H);
      if (isWide) {
        grad.addColorStop(0, '#60a5fa');
        grad.addColorStop(1, '#1d4ed8');
      } else {
        grad.addColorStop(0, '#fbbf24');
        grad.addColorStop(1, '#b45309');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, PADDLE_Y, pw, PADDLE_H, 9);
      ctx.fill();
      ctx.strokeStyle = isWide ? '#dbeafe' : '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Woven highlight notches
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let gx = x + 16; gx < x + pw - 12; gx += 18) {
        ctx.beginPath();
        ctx.moveTo(gx, PADDLE_Y + 4);
        ctx.lineTo(gx, PADDLE_Y + PADDLE_H - 4);
        ctx.stroke();
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const timeSec = now * 0.001;
      const st = stateRef.current;

      // Drifting clouds always animate for a lively sky
      for (const cl of st.clouds) {
        cl.x += cl.spd * dt;
        if (cl.x > WORLD_W + 80) cl.x = -80;
      }

      if (st.phase === 'playing') {
        // Timers
        if (st.wideTimer > 0) st.wideTimer = Math.max(0, st.wideTimer - dt);
        if (st.fireTimer > 0) st.fireTimer = Math.max(0, st.fireTimer - dt);
        if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 2.5);

        const targetW = st.wideTimer > 0 ? 168 : 112;
        st.paddleW += (targetW - st.paddleW) * Math.min(1, dt * 10);

        // Keyboard steering
        const padSpeed = 480;
        if (keysRef.current.left) st.paddleX -= padSpeed * dt;
        if (keysRef.current.right) st.paddleX += padSpeed * dt;
        const minX = st.paddleW / 2 + 8;
        const maxX = WORLD_W - st.paddleW / 2 - 8;
        st.paddleX = Math.max(minX, Math.min(maxX, st.paddleX));

        const isFire = st.fireTimer > 0;
        const survivors: Ball[] = [];

        for (const b of st.balls) {
          if (b.stuck) {
            b.x = st.paddleX;
            b.y = PADDLE_Y - BALL_R - 2;
            b.trail = [];
            survivors.push(b);
            continue;
          }

          b.trail.push({ x: b.x, y: b.y });
          if (b.trail.length > 9) b.trail.shift();

          b.x += b.vx * dt;
          b.y += b.vy * dt;

          // Wall bounces
          if (b.x - BALL_R < 6) {
            b.x = 6 + BALL_R;
            b.vx = Math.abs(b.vx);
            sfx.tone(360, 0.05, 'triangle', 0.06);
          } else if (b.x + BALL_R > WORLD_W - 6) {
            b.x = WORLD_W - 6 - BALL_R;
            b.vx = -Math.abs(b.vx);
            sfx.tone(360, 0.05, 'triangle', 0.06);
          }
          if (b.y - BALL_R < 6) {
            b.y = 6 + BALL_R;
            b.vy = Math.abs(b.vy);
            sfx.tone(420, 0.05, 'triangle', 0.06);
          }

          // Paddle bounce
          const padLeft = st.paddleX - st.paddleW / 2;
          const padRight = st.paddleX + st.paddleW / 2;
          if (
            b.vy > 0 &&
            b.y + BALL_R >= PADDLE_Y &&
            b.y - BALL_R <= PADDLE_Y + PADDLE_H &&
            b.x + BALL_R >= padLeft &&
            b.x - BALL_R <= padRight
          ) {
            const rel = (b.x - st.paddleX) / (st.paddleW / 2); // -1..1
            const speed = Math.min(590, Math.hypot(b.vx, b.vy) + 4);
            const angle = Math.max(-1.12, Math.min(1.12, rel * 1.05));
            b.vx = Math.sin(angle) * speed;
            b.vy = -Math.cos(angle) * speed;
            b.y = PADDLE_Y - BALL_R - 1;
            st.combo = 0;
            sfx.tone(290, 0.07, 'triangle', 0.1, 410);
            spawnBurst(b.x, PADDLE_Y, '#fef08a', 5);
          }

          // Brick collisions
          for (let i = st.bricks.length - 1; i >= 0; i--) {
            const br = st.bricks[i];
            const closestX = Math.max(br.x, Math.min(b.x, br.x + br.w));
            const closestY = Math.max(br.y, Math.min(b.y, br.y + br.h));
            const dx = b.x - closestX;
            const dy = b.y - closestY;
            if (dx * dx + dy * dy <= BALL_R * BALL_R) {
              // Reflect unless fire super-ball smashes straight through
              if (!isFire) {
                const overlapX = Math.min(
                  Math.abs(b.x + BALL_R - br.x),
                  Math.abs(br.x + br.w - (b.x - BALL_R))
                );
                const overlapY = Math.min(
                  Math.abs(b.y + BALL_R - br.y),
                  Math.abs(br.y + br.h - (b.y - BALL_R))
                );
                if (overlapX < overlapY) b.vx = -b.vx;
                else b.vy = -b.vy;
              }

              br.hp -= isFire ? 99 : 1;
              if (br.hp <= 0) {
                st.combo += 1;
                const basePts = br.isEgg ? 250 : br.maxHp * 50;
                const earned = basePts * Math.min(5, Math.max(1, st.combo));
                st.score += earned;
                setScore(st.score);
                spawnBurst(br.x + br.w / 2, br.y + br.h / 2, br.color, br.isEgg ? 18 : 10);
                addText(
                  br.x + br.w / 2,
                  br.y + br.h / 2,
                  st.combo >= 2 ? `+${earned} x${Math.min(5, st.combo)}` : `+${earned}`,
                  br.isEgg ? '#b45309' : '#1f242d'
                );
                st.shake = br.isEgg ? 0.35 : 0.12;
                maybeDropPower(br.x + br.w / 2, br.y + br.h / 2, br.isEgg);
                st.bricks.splice(i, 1);
                const pitch = Math.min(920, 440 + st.combo * 48);
                if (br.isEgg) sfx.coin();
                else sfx.tone(pitch, 0.08, 'triangle', 0.12, pitch * 1.18);
              } else {
                spawnBurst(closestX, closestY, '#ffffff', 5);
                sfx.tone(240, 0.06, 'square', 0.07, 190);
              }

              if (!isFire) break;
            }
          }

          // Anti-flat horizontal lock safeguard
          if (Math.abs(b.vy) < 120) {
            b.vy = b.vy < 0 ? -135 : 135;
          }

          if (b.y - BALL_R <= WORLD_H + 16) {
            survivors.push(b);
          }
        }

        st.balls = survivors;

        // Power-up drops update
        const remainingDrops: PowerDrop[] = [];
        for (const d of st.drops) {
          d.y += d.vy * dt;
          const padLeft = st.paddleX - st.paddleW / 2 - 12;
          const padRight = st.paddleX + st.paddleW / 2 + 12;
          if (d.y + 12 >= PADDLE_Y && d.y - 12 <= PADDLE_Y + PADDLE_H && d.x >= padLeft && d.x <= padRight) {
            sfx.success();
            if (d.kind === 'multi') {
              const src = st.balls[0] ?? { x: st.paddleX, y: PADDLE_Y - BALL_R - 4, vx: 120, vy: -380 };
              const spd = Math.max(390, Math.hypot(src.vx, src.vy));
              if (st.balls.length < 7) {
                st.balls.push(
                  { x: src.x, y: src.y, vx: -spd * 0.45, vy: -spd * 0.89, stuck: false, trail: [] },
                  { x: src.x, y: src.y, vx: spd * 0.45, vy: -spd * 0.89, stuck: false, trail: [] }
                );
              }
              addText(d.x, PADDLE_Y - 18, '3x Civciv!', '#b45309');
            } else if (d.kind === 'wide') {
              st.wideTimer = 12;
              addText(d.x, PADDLE_Y - 18, 'Geniş Sepet!', '#1d4ed8');
            } else if (d.kind === 'fire') {
              st.fireTimer = 6.5;
              addText(d.x, PADDLE_Y - 18, 'Altın Alev!', '#ea580c');
            } else if (d.kind === 'life') {
              st.lives = Math.min(5, st.lives + 1);
              setLives(st.lives);
              addText(d.x, PADDLE_Y - 18, '+1 Can!', '#be123c');
            }
            spawnBurst(d.x, PADDLE_Y, '#facc15', 14);
            continue;
          }
          if (d.y < WORLD_H + 30) remainingDrops.push(d);
        }
        st.drops = remainingDrops;

        // Lost all balls?
        if (st.balls.length === 0) {
          sfx.hit();
          st.lives -= 1;
          setLives(st.lives);
          st.shake = 0.4;
          if (st.lives <= 0) {
            st.phase = 'gameover';
            persistBest(st.score, st.level);
            setPhase('gameover');
          } else {
            resetBallOnPaddle();
          }
        }

        // Level cleared!
        if (st.bricks.length === 0) {
          sfx.success();
          st.score += 300 * st.level;
          setScore(st.score);
          persistBest(st.score, st.level);
          st.phase = 'levelclear';
          setPhase('levelclear');
        }

        buffSyncTick += dt;
        if (buffSyncTick > 0.15) {
          buffSyncTick = 0;
          setActiveBuffs({ wide: st.wideTimer > 0, fire: st.fireTimer > 0 });
        }
      }

      // Particles & floating texts
      st.particles = st.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 290 * dt;
        p.life -= dt;
        return p.life > 0;
      });
      st.texts = st.texts.filter((t) => {
        t.y += t.vy * dt;
        t.life -= dt;
        return t.life > 0;
      });

      // Render sunny meadow background
      ctx.save();
      if (st.shake > 0) {
        ctx.translate(
          (Math.random() - 0.5) * 10 * st.shake,
          (Math.random() - 0.5) * 10 * st.shake
        );
      }

      const skyGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      skyGrad.addColorStop(0, '#38bdf8');
      skyGrad.addColorStop(0.55, '#bae6fd');
      skyGrad.addColorStop(0.84, '#fef9c3');
      skyGrad.addColorStop(1, '#bbf7d0');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Soft sun glow top-right
      ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.beginPath();
      ctx.arc(WORLD_W - 72, 62, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(WORLD_W - 72, 62, 32, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy clouds
      for (const cl of st.clouds) {
        ctx.save();
        ctx.translate(cl.x, cl.y);
        ctx.scale(cl.s, cl.s);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 38, 16, 0, 0, Math.PI * 2);
        ctx.ellipse(-22, 6, 22, 12, 0, 0, Math.PI * 2);
        ctx.ellipse(22, 5, 24, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Rolling sunlit hills at bottom
      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.moveTo(0, WORLD_H);
      ctx.lineTo(0, WORLD_H - 70);
      ctx.quadraticCurveTo(180, WORLD_H - 125, 360, WORLD_H - 75);
      ctx.quadraticCurveTo(500, WORLD_H - 40, WORLD_W, WORLD_H - 85);
      ctx.lineTo(WORLD_W, WORLD_H);
      ctx.closePath();
      ctx.fill();

      // Draw bricks
      for (const br of st.bricks) {
        if (br.isEgg) {
          // Glowing golden egg crate
          ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
          ctx.beginPath();
          ctx.roundRect(br.x - 3, br.y - 3, br.w + 6, br.h + 6, 10);
          ctx.fill();
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(br.x, br.y, br.w, br.h, 8);
          ctx.fill();
          ctx.stroke();
          // Shimmering egg icon centered
          const pulse = Math.sin(timeSec * 6 + br.id) * 1.1;
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(
            br.x + br.w / 2,
            br.y + br.h / 2,
            8 + pulse * 0.4,
            10 + pulse * 0.4,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(br.x + br.w / 2 - 2.5, br.y + br.h / 2 - 3, 2, 3.2, -0.4, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        // Shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.beginPath();
        ctx.roundRect(br.x + 1, br.y + 4, br.w, br.h, 7);
        ctx.fill();

        // Glossy wooden brick body
        const bGrad = ctx.createLinearGradient(br.x, br.y, br.x, br.y + br.h);
        bGrad.addColorStop(0, br.color);
        bGrad.addColorStop(1, br.shade);
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 7);
        ctx.fill();

        // Top glossy highlight
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.roundRect(br.x + 4, br.y + 3, br.w - 8, 6, 4);
        ctx.fill();

        // HP cracks for sturdy bricks
        if (br.hp < br.maxHp) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(br.x + br.w * 0.35, br.y);
          ctx.lineTo(br.x + br.w * 0.48, br.y + br.h * 0.55);
          ctx.lineTo(br.x + br.w * 0.4, br.y + br.h);
          if (br.maxHp - br.hp >= 2) {
            ctx.moveTo(br.x + br.w * 0.72, br.y);
            ctx.lineTo(br.x + br.w * 0.62, br.y + br.h * 0.6);
            ctx.lineTo(br.x + br.w * 0.76, br.y + br.h);
          }
          ctx.stroke();
        }
      }

      // Draw power-up drops
      for (const d of st.drops) {
        const meta =
          d.kind === 'multi'
            ? { bg: '#facc15', fg: '#422006', label: '3x' }
            : d.kind === 'wide'
              ? { bg: '#3b82f6', fg: '#ffffff', label: '↔' }
              : d.kind === 'fire'
                ? { bg: '#f97316', fg: '#ffffff', label: '★' }
                : { bg: '#fb7185', fg: '#ffffff', label: '♥' };
        ctx.fillStyle = meta.bg;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = meta.fg;
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.label, d.x, d.y + 0.5);
      }

      // Draw paddle & chick balls
      drawPaddle(st.paddleX, st.paddleW, st.wideTimer > 0);
      for (const b of st.balls) {
        drawChickBall(b, st.fireTimer > 0, timeSec);
      }

      // Subtle launch hint when ball is resting on paddle
      if (st.phase === 'playing' && st.balls.some((b) => b.stuck)) {
        ctx.fillStyle = 'rgba(31, 36, 45, 0.76)';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Başlatmak için tıkla veya Boşluk tuşuna bas', WORLD_W / 2, PADDLE_Y - 38);
      }

      // Splinter particles
      for (const p of st.particles) {
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating score texts
      for (const t of st.texts) {
        ctx.globalAlpha = Math.max(0, t.life * 1.4);
        ctx.font = '800 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(t.text, t.x + 1, t.y + 1);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [persistBest, resetBallOnPaddle]);

  const movePaddleToClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * WORLD_W;
    const st = stateRef.current;
    const minX = st.paddleW / 2 + 8;
    const maxX = WORLD_W - st.paddleW / 2 - 8;
    st.paddleX = Math.max(minX, Math.min(maxX, x));
  };

  return (
    <GameShell
      title="Civciv Topu"
      subtitle="Sepeti kaydır · Tuğlaları kır · Altın yumurtaları yakala"
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums pr-1">
          <span className="text-[#fde047] font-bold">S{level}</span>
          <span className="text-[#f3f6fb] font-semibold">{score}</span>
          <span className="flex items-center gap-0.5">
            {Array.from({ length: Math.min(5, Math.max(3, lives)) }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${i < lives ? 'text-[#fb7185]' : 'text-[#334155]'}`}
                fill={i < lives ? 'currentColor' : 'none'}
              />
            ))}
          </span>
        </div>
      }
    >
      <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-5 gap-3 bg-[#0f172a]">
        <div className="w-full max-w-[500px] flex items-center justify-between text-xs text-[#cbd5e1] px-1 tabular-nums">
          <span className="flex items-center gap-2">
            <span>
              Bölüm <strong className="text-[#fde047]">{level}</strong>
            </span>
            <span>·</span>
            <span>
              Skor <strong className="text-white">{score}</strong>
            </span>
            {activeBuffs.wide && <span className="text-[#60a5fa] font-semibold">· Geniş</span>}
            {activeBuffs.fire && <span className="text-[#fb923c] font-semibold">· Alev</span>}
          </span>
          <span className="flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-[#facc15]" />
            <span>
              {best.bestScore} · S{best.bestLevel}
            </span>
          </span>
        </div>

        <div className="relative w-full max-w-[500px] aspect-[600/680] max-h-[70dvh] rounded-2xl overflow-hidden border-2 border-[#38bdf8]/40 shadow-2xl bg-[#38bdf8]">
          <canvas
            ref={canvasRef}
            width={WORLD_W}
            height={WORLD_H}
            onPointerMove={(e) => {
              if (phase === 'playing') movePaddleToClientX(e.clientX);
            }}
            onPointerDown={(e) => {
              if (phase === 'playing') {
                movePaddleToClientX(e.clientX);
                launchStuckBalls();
              }
            }}
            className="w-full h-full block touch-none cursor-pointer"
          />

          {phase === 'menu' && (
            <div className="absolute inset-0 bg-[#0c1a2b]/68 flex flex-col items-center justify-center text-center p-6 gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#facc15]/20 border-2 border-[#facc15]/70 flex items-center justify-center">
                <Sparkles className="w-7 h-7 text-[#fde047]" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <h3 className="font-display text-3xl font-extrabold text-[#fef08a]">
                  Civciv Topu
                </h3>
                <p className="text-sm text-[#e2e8f0]">
                  Gözlüklü civcivi fırlat, renkli ahşap tuğlaları kır ve{' '}
                  <strong className="text-[#fde047]">altın yumurtalardan</strong> düşen güçleri
                  sepetinle yakala!
                </p>
              </div>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[48px] px-8 rounded-2xl bg-[#facc15] hover:bg-[#fde047] text-[#1f1907] font-extrabold text-sm flex items-center gap-2 cursor-pointer transition-colors border border-[#eab308]"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                Oyunu Başlat
              </button>
              <p className="text-xs text-[#cbd5e1]">
                Fare / Parmağını sürükle veya A / D · Boşluk: Fırlat
              </p>
            </div>
          )}

          {phase === 'levelclear' && (
            <div className="absolute inset-0 bg-[#0b2319]/80 flex flex-col items-center justify-center text-center p-6 gap-4">
              <h3 className="font-display text-3xl font-extrabold text-[#fef08a]">
                Bölüm {level} Temizlendi!
              </h3>
              <p className="text-sm text-[#e2e8f0] tabular-nums">
                Skor: <strong className="text-white">{score}</strong>
              </p>
              <button
                type="button"
                onClick={startNextLevel}
                className="min-h-[48px] px-8 rounded-2xl bg-[#4ade80] hover:bg-[#86efac] text-[#052e16] font-extrabold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                Bölüm {level + 1}&apos;e Geç
              </button>
            </div>
          )}

          {phase === 'gameover' && (
            <div className="absolute inset-0 bg-[#1f1215]/84 flex flex-col items-center justify-center text-center p-6 gap-4">
              <h3 className="font-display text-3xl font-extrabold text-[#fde047]">
                Oyun Bitti!
              </h3>
              <p className="text-sm text-[#e2e8f0] tabular-nums">
                Skor: <strong className="text-white">{score}</strong> · Rekor:{' '}
                <strong className="text-[#fde047]">{best.bestScore}</strong>
              </p>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[48px] px-8 rounded-2xl bg-[#facc15] hover:bg-[#fde047] text-[#1f1907] font-extrabold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Tekrar Oyna
              </button>
            </div>
          )}
        </div>

        {/* Touch steering helper buttons */}
        <div className="w-full max-w-[500px] grid grid-cols-3 gap-2 md:hidden">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              keysRef.current.left = true;
            }}
            onPointerUp={() => {
              keysRef.current.left = false;
            }}
            onPointerLeave={() => {
              keysRef.current.left = false;
            }}
            aria-label="Sola kaydır"
            className="min-h-[46px] rounded-xl bg-[#1e293b] active:bg-[#334155] border border-[#334155] flex items-center justify-center text-[#f8fafc] touch-none cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              launchStuckBalls();
            }}
            className="min-h-[46px] rounded-xl bg-[#facc15] active:bg-[#fde047] text-[#1f1907] font-extrabold text-xs touch-none cursor-pointer"
          >
            FIRLAT
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              keysRef.current.right = true;
            }}
            onPointerUp={() => {
              keysRef.current.right = false;
            }}
            onPointerLeave={() => {
              keysRef.current.right = false;
            }}
            aria-label="Sağa kaydır"
            className="min-h-[46px] rounded-xl bg-[#1e293b] active:bg-[#334155] border border-[#334155] flex items-center justify-center text-[#f8fafc] touch-none cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </GameShell>
  );
}
