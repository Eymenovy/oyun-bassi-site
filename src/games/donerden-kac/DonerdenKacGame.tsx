import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Shield, Play, RotateCcw, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const STORAGE_KEY = 'oyun_bassi_donerden_kac_best_v1';

const CANVAS_W = 540;
const CANVAS_H = 620;
const LANE_X = [135, 270, 405];
const PLAYER_Y = 515;

type ObstacleKind = 'doner' | 'mangal' | 'kasa';
type PickupKind = 'lavas' | 'ayran';

interface Entity {
  id: number;
  lane: number;
  y: number;
  kind: ObstacleKind | PickupKind;
  isPickup: boolean;
  hit?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

function loadBest(): number {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch {
    return 0;
  }
}

function saveBest(score: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.floor(score)));
  } catch {
    // ignore storage errors
  }
}

export function DonerdenKacGame({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [phase, setPhase] = useState<'menu' | 'playing' | 'gameover'>('menu');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() => loadBest());
  const [hasShield, setHasShield] = useState(false);
  const [combo, setCombo] = useState(0);

  const stateRef = useRef({
    phase: 'menu' as 'menu' | 'playing' | 'gameover',
    lane: 1,
    x: LANE_X[1],
    jumpZ: 0,
    jumpVz: 0,
    score: 0,
    distance: 0,
    speed: 330,
    combo: 0,
    shield: false,
    shake: 0,
    spawnTimer: 0.9,
    pickupTimer: 2.2,
    nextId: 1,
    entities: [] as Entity[],
    particles: [] as Particle[],
    scrollY: 0,
  });

  const moveLane = useCallback((dir: -1 | 1) => {
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    const next = Math.max(0, Math.min(2, st.lane + dir));
    if (next !== st.lane) {
      st.lane = next;
      sfx.tone(dir < 0 ? 310 : 350, 0.06, 'triangle', 0.09, dir < 0 ? 250 : 410);
    }
  }, []);

  const triggerJump = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    if (st.jumpZ <= 2) {
      st.jumpVz = 590;
      sfx.jump();
    }
  }, []);

  const startGame = useCallback(() => {
    stateRef.current = {
      phase: 'playing',
      lane: 1,
      x: LANE_X[1],
      jumpZ: 0,
      jumpVz: 0,
      score: 0,
      distance: 0,
      speed: 330,
      combo: 0,
      shield: false,
      shake: 0,
      spawnTimer: 0.85,
      pickupTimer: 2.0,
      nextId: 1,
      entities: [],
      particles: [],
      scrollY: 0,
    };
    setScore(0);
    setHasShield(false);
    setCombo(0);
    setPhase('playing');
    sfx.click();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', ' '].includes(k)) e.preventDefault();
      if (k === 'arrowleft' || k === 'a') moveLane(-1);
      else if (k === 'arrowright' || k === 'd') moveLane(1);
      else if (k === 'arrowup' || k === 'w' || k === ' ') triggerJump();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveLane, triggerJump]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();
    let hudTimer = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 14) => {
      const st = stateRef.current;
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 80 + Math.random() * 190;
        st.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.45 + Math.random() * 0.25,
          color,
        });
      }
    };

    const drawDonerSpit = (x: number, y: number, t: number) => {
      const wobble = Math.sin(t * 0.015) * 4;
      // metal base
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 24, y + 18, 48, 14);
      // rotating skewered meat cone
      const meatGrad = ctx.createLinearGradient(x - 28, y, x + 28, y);
      meatGrad.addColorStop(0, '#5c260e');
      meatGrad.addColorStop(0.5, '#b45309');
      meatGrad.addColorStop(1, '#451a03');
      ctx.fillStyle = meatGrad;
      ctx.beginPath();
      ctx.moveTo(x - 29, y - 34);
      ctx.lineTo(x + 29, y - 34);
      ctx.lineTo(x + 17, y + 20);
      ctx.lineTo(x - 17, y + 20);
      ctx.closePath();
      ctx.fill();
      // roasted layers
      ctx.strokeStyle = 'rgba(253, 186, 116, 0.35)';
      ctx.lineWidth = 3;
      for (let ly = -22; ly <= 10; ly += 10) {
        ctx.beginPath();
        ctx.moveTo(x - 21 + Math.abs(ly) * 0.14, y + ly);
        ctx.lineTo(x + 21 - Math.abs(ly) * 0.14, y + ly + wobble * 0.25);
        ctx.stroke();
      }
      // skewer rod
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x - 2.5, y - 50, 5, 18);
      // fire glow underneath
      ctx.fillStyle = 'rgba(249, 115, 22, 0.55)';
      ctx.beginPath();
      ctx.arc(x, y + 22, 22 + wobble * 0.6, 0, Math.PI, true);
      ctx.fill();
    };

    const drawMangal = (x: number, y: number, t: number) => {
      // cart wheels
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(x - 26, y + 24, 8, 0, Math.PI * 2);
      ctx.arc(x + 26, y + 24, 8, 0, Math.PI * 2);
      ctx.fill();
      // steel grill body
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 36, y - 10, 72, 30);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 36, y - 10, 72, 30);
      // glowing embers
      const ember = ctx.createLinearGradient(x - 30, y - 10, x + 30, y - 10);
      ember.addColorStop(0, '#dc2626');
      ember.addColorStop(0.5, '#f97316');
      ember.addColorStop(1, '#dc2626');
      ctx.fillStyle = ember;
      ctx.fillRect(x - 31, y - 8, 62, 10);
      // smoke wisps
      ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
      for (let i = -1; i <= 1; i++) {
        const sy = ((t * 0.04 + i * 24) % 28);
        ctx.beginPath();
        ctx.arc(x + i * 18 + Math.sin(t * 0.01 + i) * 4, y - 18 - sy, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawKasa = (x: number, y: number) => {
      // jumpable wooden pepper crate
      ctx.fillStyle = '#92400e';
      ctx.fillRect(x - 30, y - 8, 60, 26);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 30, y - 8, 60, 26);
      // peppers inside
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(x - 14, y - 8, 7, 0, Math.PI * 2);
      ctx.arc(x + 14, y - 8, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.arc(x, y - 10, 7, 0, Math.PI * 2);
      ctx.fill();
      // small upward arrow cue indicating jumpable
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▲', x, y + 10);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      if (st.phase === 'playing') {
        st.speed = Math.min(680, 330 + st.distance * 0.032);
        st.distance += st.speed * dt;
        st.scrollY = (st.scrollY + st.speed * dt) % 64;
        st.score += dt * (12 + st.combo * 2);

        // Smooth lane lerp
        const targetX = LANE_X[st.lane];
        st.x += (targetX - st.x) * Math.min(1, dt * 16);

        // Jump physics
        if (st.jumpZ > 0 || st.jumpVz > 0) {
          st.jumpZ += st.jumpVz * dt;
          st.jumpVz -= 1850 * dt;
          if (st.jumpZ <= 0) {
            st.jumpZ = 0;
            st.jumpVz = 0;
          }
        }

        // Spawn obstacles
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          const lane = Math.floor(Math.random() * 3);
          const r = Math.random();
          const kind: ObstacleKind = r < 0.42 ? 'doner' : r < 0.72 ? 'kasa' : 'mangal';
          st.entities.push({ id: st.nextId++, lane, y: -55, kind, isPickup: false });
          // Occasional double lane blocker after warming up
          if (st.speed > 410 && Math.random() < 0.42) {
            const lane2 = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
            st.entities.push({
              id: st.nextId++,
              lane: lane2,
              y: -55,
              kind: Math.random() < 0.5 ? 'kasa' : 'doner',
              isPickup: false,
            });
          }
          st.spawnTimer = Math.max(0.52, 1.15 - (st.speed - 330) / 700);
        }

        // Spawn pickups
        st.pickupTimer -= dt;
        if (st.pickupTimer <= 0) {
          const lane = Math.floor(Math.random() * 3);
          const kind: PickupKind = !st.shield && Math.random() < 0.28 ? 'ayran' : 'lavas';
          st.entities.push({ id: st.nextId++, lane, y: -45, kind, isPickup: true });
          st.pickupTimer = 1.9 + Math.random() * 1.4;
        }

        // Update entities & check collisions
        const nextEntities: Entity[] = [];
        for (const e of st.entities) {
          e.y += st.speed * dt;
          const ex = LANE_X[e.lane];
          const dx = Math.abs(st.x - ex);
          const dy = Math.abs(PLAYER_Y - e.y);

          if (!e.hit && dx < 36 && dy < 32) {
            if (e.isPickup) {
              e.hit = true;
              if (e.kind === 'ayran') {
                st.shield = true;
                setHasShield(true);
                sfx.success();
                spawnBurst(ex, e.y, '#38bdf8', 16);
              } else {
                st.combo += 1;
                st.score += 50 + st.combo * 10;
                setCombo(st.combo);
                sfx.coin();
                spawnBurst(ex, e.y, '#facc15', 12);
              }
              continue;
            } else {
              // Low crate can be jumped over!
              const cleared = e.kind === 'kasa' && st.jumpZ > 36;
              if (!cleared) {
                e.hit = true;
                if (st.shield) {
                  st.shield = false;
                  setHasShield(false);
                  st.shake = 0.25;
                  sfx.tone(440, 0.22, 'sawtooth', 0.16, 180);
                  spawnBurst(ex, e.y, '#38bdf8', 18);
                  continue;
                }
                st.phase = 'gameover';
                st.shake = 0.4;
                sfx.hit();
                spawnBurst(st.x, PLAYER_Y, '#f97316', 24);
                const finalScore = Math.floor(st.score);
                const prevBest = loadBest();
                if (finalScore > prevBest) {
                  saveBest(finalScore);
                  setBest(finalScore);
                }
                setScore(finalScore);
                setPhase('gameover');
                continue;
              }
            }
          }

          if (e.y < CANVAS_H + 80) nextEntities.push(e);
        }
        st.entities = nextEntities;

        if (st.shake > 0) st.shake = Math.max(0, st.shake - dt);

        hudTimer += dt;
        if (hudTimer > 0.08) {
          hudTimer = 0;
          setScore(Math.floor(st.score));
        }
      }

      // Particles
      st.particles = st.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        return p.life > 0;
      });

      // Render night bazaar street
      ctx.save();
      if (st.shake > 0) {
        ctx.translate((Math.random() - 0.5) * 14 * st.shake, (Math.random() - 0.5) * 14 * st.shake);
      }

      // Side bazaar stalls backdrop
      ctx.fillStyle = '#18111b';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Cobblestone road
      const roadGrad = ctx.createLinearGradient(0, 0, CANVAS_W, 0);
      roadGrad.addColorStop(0, '#1e1924');
      roadGrad.addColorStop(0.5, '#2a2232');
      roadGrad.addColorStop(1, '#1e1924');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(58, 0, CANVAS_W - 116, CANVAS_H);

      // Curbs
      ctx.fillStyle = '#f97316';
      ctx.fillRect(52, 0, 6, CANVAS_H);
      ctx.fillRect(CANVAS_W - 58, 0, 6, CANVAS_H);

      // Scrolling dashed lane lines
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 4;
      ctx.setLineDash([28, 36]);
      ctx.lineDashOffset = -st.scrollY;
      for (const lx of [202, 338]) {
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, CANVAS_H);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Warm bazaar string bulbs on sides
      for (let y = (st.scrollY % 64) - 64; y < CANVAS_H + 64; y += 64) {
        const glowL = ctx.createRadialGradient(34, y, 2, 34, y, 24);
        glowL.addColorStop(0, 'rgba(253, 224, 71, 0.9)');
        glowL.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = glowL;
        ctx.fillRect(8, y - 24, 52, 48);

        const glowR = ctx.createRadialGradient(CANVAS_W - 34, y, 2, CANVAS_W - 34, y, 24);
        glowR.addColorStop(0, 'rgba(251, 146, 60, 0.9)');
        glowR.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = glowR;
        ctx.fillRect(CANVAS_W - 60, y - 24, 52, 48);
      }

      // Draw entities sorted by y
      const sorted = [...st.entities].sort((a, b) => a.y - b.y);
      for (const e of sorted) {
        const ex = LANE_X[e.lane];
        // shadow
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(ex, e.y + 22, 26, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        if (e.kind === 'doner') drawDonerSpit(ex, e.y, now);
        else if (e.kind === 'mangal') drawMangal(ex, e.y, now);
        else if (e.kind === 'kasa') drawKasa(ex, e.y);
        else if (e.kind === 'lavas') {
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.ellipse(ex, e.y, 18, 12, Math.sin(now * 0.008) * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (e.kind === 'ayran') {
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(ex - 11, e.y - 16, 22, 30);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(ex - 11, e.y - 4, 22, 10);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(ex - 13, e.y - 19, 26, 5);
        }
      }

      // Draw player runner
      const px = st.x;
      const py = PLAYER_Y - st.jumpZ;
      const scale = 1 + st.jumpZ * 0.0025;

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(px, PLAYER_Y + 20, 20 * (1 - st.jumpZ * 0.003), 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.scale(scale, scale);
      if (st.shield) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Body & head
      ctx.fillStyle = '#ff5c28';
      ctx.beginPath();
      ctx.roundRect(-16, -12, 32, 34, 10);
      ctx.fill();
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Running legs swing
      const swing = Math.sin(now * 0.022) * 8;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-12, 18, 8, 12 + swing * 0.3);
      ctx.fillRect(4, 18, 8, 12 - swing * 0.3);
      // Head
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -22, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, -25, 13, Math.PI, 0);
      ctx.fill();
      ctx.restore();

      // Particles
      for (const p of st.particles) {
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) {
      moveLane(dx < 0 ? -1 : 1);
    } else if (dy < -28) {
      triggerJump();
    }
  };

  return (
    <GameShell
      title="Dönerden Kaç"
      subtitle="Şerit değiştir · Biber kasalarından zıpla · Ayran kalkanını kap"
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums pr-1">
          {hasShield && (
            <span className="text-[#38bdf8] flex items-center gap-1 font-semibold">
              <Shield className="w-3.5 h-3.5" />
              Kalkan
            </span>
          )}
          <span className="text-[#fde047] font-semibold">{score}</span>
        </div>
      }
    >
      <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-5 gap-3 bg-[#0e0a10]">
        <div className="w-full max-w-[460px] flex items-center justify-between text-xs text-[#cbb8cb] px-1 tabular-nums">
          <span>
            Skor <strong className="text-[#fef08a]">{score}</strong>
            {combo > 0 && <span className="text-[#fb923c]"> · Lavaş x{combo}</span>}
          </span>
          <span>Rekor: {best}</span>
        </div>

        <div className="relative w-full max-w-[460px] aspect-[540/620] max-h-[68dvh] rounded-2xl overflow-hidden border border-[#3e2a2f] shadow-2xl bg-[#18111b]">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            className="w-full h-full block touch-none"
          />

          {phase === 'menu' && (
            <div className="absolute inset-0 bg-[#140c12]/80 flex flex-col items-center justify-center text-center p-6 gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#f97316]/20 border border-[#f97316]/50 flex items-center justify-center">
                <Flame className="w-6 h-6 text-[#fb923c]" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <h3 className="font-display text-3xl font-extrabold text-[#ffedd5]">
                  Dönerden Kaç
                </h3>
                <p className="text-sm text-[#e2cbd0]">
                  Dev döner şişleri ve mangal arabalarından sıyrıl, biber kasalarının üstünden
                  zıpla. <strong className="text-[#7dd3fc]">Ayran</strong> kalkan verir,{' '}
                  <strong className="text-[#fde047]">Lavaş</strong> kombo kazandırır!
                </p>
              </div>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[46px] px-7 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                Koşuya Başla
              </button>
              <p className="text-xs text-[#cbb8cb]">A / D · Boşluk veya kaydırma</p>
            </div>
          )}

          {phase === 'gameover' && (
            <div className="absolute inset-0 bg-[#1c0c0a]/85 flex flex-col items-center justify-center text-center p-6 gap-4">
              <h3 className="font-display text-3xl font-extrabold text-[#fdba74]">
                Dönersiz Yakalandın!
              </h3>
              <p className="text-sm text-[#e2cbd0] tabular-nums">
                Skor: <strong className="text-white">{score}</strong> · Rekor:{' '}
                <strong className="text-[#fde047]">{best}</strong>
              </p>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[46px] px-7 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Tekrar Koş
              </button>
            </div>
          )}
        </div>

        {/* Touch Lane & Jump Buttons */}
        <div className="w-full max-w-[460px] grid grid-cols-3 gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              moveLane(-1);
            }}
            aria-label="Sol şerit"
            className="min-h-[48px] rounded-xl bg-[#1f1722] active:bg-[#3a2632] border border-[#3e2a2f] flex items-center justify-center text-[#ffedd5] touch-none cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerJump();
            }}
            aria-label="Zıpla"
            className="min-h-[48px] rounded-xl bg-[#ff5c28]/20 active:bg-[#ff5c28]/45 border border-[#ff5c28]/50 flex items-center justify-center text-[#ffedd5] font-semibold text-xs gap-1 touch-none cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
            <span>Zıpla</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              moveLane(1);
            }}
            aria-label="Sağ şerit"
            className="min-h-[48px] rounded-xl bg-[#1f1722] active:bg-[#3a2632] border border-[#3e2a2f] flex items-center justify-center text-[#ffedd5] touch-none cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </GameShell>
  );
}
