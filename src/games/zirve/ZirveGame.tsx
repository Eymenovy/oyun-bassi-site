import { useCallback, useEffect, useRef, useState } from 'react';
import { Mountain, Play, RotateCcw, ArrowLeft, ArrowRight } from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const STORAGE_KEY = 'oyun_bassi_zirve_best_v1';

const CANVAS_W = 460;
const CANVAS_H = 620;
const GRAVITY = 1350;
const JUMP_VY = -640;
const SPRING_VY = -960;

type PlatKind = 'stone' | 'moving' | 'crumble' | 'spring';

interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatKind;
  vx: number;
  broken?: boolean;
}

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  spd: number;
  drift: number;
}

function loadBest(): number {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch {
    return 0;
  }
}

function saveBest(m: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.floor(m)));
  } catch {
    // ignore storage errors
  }
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function hexMix(a: [number, number, number], b: [number, number, number], t: number) {
  const c = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(lerp(a[0], b[0], c))}, ${Math.round(lerp(a[1], b[1], c))}, ${Math.round(
    lerp(a[2], b[2], c)
  )})`;
}

export function ZirveGame({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef({ left: false, right: false, dragX: null as number | null });

  const [phase, setPhase] = useState<'menu' | 'playing' | 'gameover'>('menu');
  const [altitude, setAltitude] = useState(0);
  const [best, setBest] = useState<number>(() => loadBest());

  const makeInitialPlatforms = (): Platform[] => {
    const plats: Platform[] = [
      { x: 145, y: 540, w: 170, h: 16, kind: 'stone', vx: 0 },
    ];
    let y = 455;
    for (let i = 0; i < 14; i++) {
      const w = 96;
      const x = 30 + Math.random() * (CANVAS_W - w - 60);
      plats.push({ x, y, w, h: 14, kind: i === 5 ? 'spring' : 'stone', vx: 0 });
      y -= 68 + Math.random() * 22;
    }
    return plats;
  };

  const stateRef = useRef({
    phase: 'menu' as 'menu' | 'playing' | 'gameover',
    player: { x: CANVAS_W / 2, y: 500, vx: 0, vy: JUMP_VY },
    cameraY: 0,
    maxHeight: 0,
    platforms: makeInitialPlatforms(),
    snow: Array.from({ length: 42 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      r: 1.5 + Math.random() * 2.5,
      spd: 28 + Math.random() * 48,
      drift: (Math.random() - 0.5) * 18,
    })) as SnowFlake[],
    stars: Array.from({ length: 48 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H * 0.72,
      r: 1 + Math.random() * 1.8,
    })),
  });

  const startGame = useCallback(() => {
    stateRef.current.phase = 'playing';
    stateRef.current.player = { x: CANVAS_W / 2, y: 500, vx: 0, vy: JUMP_VY };
    stateRef.current.cameraY = 0;
    stateRef.current.maxHeight = 0;
    stateRef.current.platforms = makeInitialPlatforms();
    setAltitude(0);
    setPhase('playing');
    sfx.jump();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        e.preventDefault();
        inputRef.current.left = true;
      } else if (k === 'arrowright' || k === 'd') {
        e.preventDefault();
        inputRef.current.right = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') inputRef.current.left = false;
      else if (k === 'arrowright' || k === 'd') inputRef.current.right = false;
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
    let hudTimer = 0;

    const spawnPlatformAbove = (topY: number, altM: number): Platform => {
      const diff = Math.min(1, altM / 320);
      const w = lerp(96, 68, diff);
      const x = 22 + Math.random() * (CANVAS_W - w - 44);
      const r = Math.random();
      let kind: PlatKind = 'stone';
      let vx = 0;
      if (r < 0.14) kind = 'spring';
      else if (r < 0.14 + diff * 0.28) {
        kind = 'moving';
        vx = (Math.random() < 0.5 ? -1 : 1) * (58 + diff * 72);
      } else if (r < 0.14 + diff * 0.52) {
        kind = 'crumble';
      }
      return { x, y: topY, w, h: 14, kind, vx };
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      // Snow particles always drift softly for alpine atmosphere
      const currentAltM = Math.floor(st.maxHeight / 10);
      const windGust =
        st.phase === 'playing' && currentAltM > 80
          ? Math.sin(now * 0.0012) * Math.min(95, (currentAltM - 80) * 0.65)
          : 0;

      for (const fl of st.snow) {
        fl.y += fl.spd * dt;
        fl.x += (fl.drift + windGust * 0.45) * dt;
        if (fl.y > CANVAS_H + 8) {
          fl.y = -8;
          fl.x = Math.random() * CANVAS_W;
        }
        if (fl.x < -10) fl.x = CANVAS_W + 10;
        if (fl.x > CANVAS_W + 10) fl.x = -10;
      }

      if (st.phase === 'playing') {
        const p = st.player;
        const inp = inputRef.current;
        let targetVx = 0;
        if (inp.left) targetVx -= 320;
        if (inp.right) targetVx += 320;
        if (inp.dragX !== null) {
          const diff = inp.dragX - p.x;
          targetVx = Math.max(-360, Math.min(360, diff * 6.5));
        }

        p.vx += (targetVx - p.vx) * Math.min(1, dt * 13);
        p.x += (p.vx + windGust * 0.55) * dt;

        // Classic horizontal screen wrap
        if (p.x < -14) p.x = CANVAS_W + 14;
        if (p.x > CANVAS_W + 14) p.x = -14;

        const prevY = p.y;
        p.vy += GRAVITY * dt;
        p.y += p.vy * dt;

        // Move platforms
        for (const pl of st.platforms) {
          if (pl.kind === 'moving') {
            pl.x += pl.vx * dt;
            if (pl.x < 16) {
              pl.x = 16;
              pl.vx = Math.abs(pl.vx);
            } else if (pl.x + pl.w > CANVAS_W - 16) {
              pl.x = CANVAS_W - 16 - pl.w;
              pl.vx = -Math.abs(pl.vx);
            }
          }
        }

        // One-way landing collision (falling downward)
        if (p.vy > 0) {
          for (const pl of st.platforms) {
            if (pl.broken) continue;
            if (
              p.x + 12 > pl.x &&
              p.x - 12 < pl.x + pl.w &&
              prevY + 18 <= pl.y + 8 &&
              p.y + 18 >= pl.y
            ) {
              if (pl.kind === 'spring') {
                p.vy = SPRING_VY;
                sfx.tone(420, 0.22, 'triangle', 0.16, 980);
              } else if (pl.kind === 'crumble') {
                p.vy = JUMP_VY;
                pl.broken = true;
                sfx.tone(240, 0.12, 'square', 0.08, 130);
              } else {
                p.vy = JUMP_VY;
                sfx.jump();
              }
              p.y = pl.y - 18;
              break;
            }
          }
        }

        // Camera follows upward climb
        if (p.y < st.cameraY + CANVAS_H * 0.42) {
          st.cameraY = p.y - CANVAS_H * 0.42;
        }
        const climbed = Math.max(0, 500 - p.y);
        if (climbed > st.maxHeight) {
          st.maxHeight = climbed;
        }

        // Recycle platforms & generate higher ledges
        st.platforms = st.platforms.filter((pl) => pl.y < st.cameraY + CANVAS_H + 80);
        let highestY = st.platforms.reduce((min, pl) => Math.min(min, pl.y), st.cameraY + 200);
        while (highestY > st.cameraY - 120) {
          const gap = 64 + Math.random() * Math.min(48, 22 + currentAltM * 0.09);
          highestY -= gap;
          st.platforms.push(spawnPlatformAbove(highestY, currentAltM));
        }

        // Fall below camera -> game over
        if (p.y > st.cameraY + CANVAS_H + 50) {
          st.phase = 'gameover';
          sfx.hit();
          const finalAlt = Math.floor(st.maxHeight / 10);
          const prevBest = loadBest();
          if (finalAlt > prevBest) {
            saveBest(finalAlt);
            setBest(finalAlt);
          }
          setAltitude(finalAlt);
          setPhase('gameover');
        }

        hudTimer += dt;
        if (hudTimer > 0.08) {
          hudTimer = 0;
          setAltitude(Math.floor(st.maxHeight / 10));
        }
      }

      // Draw altitude-shifting dusk-to-starlight sky gradient
      const skyT = Math.min(1, st.maxHeight / 2800);
      const topCol = hexMix([42, 48, 92], [8, 12, 26], skyT);
      const botCol = hexMix([218, 134, 96], [24, 34, 62], skyT);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      skyGrad.addColorStop(0, topCol);
      skyGrad.addColorStop(1, botCol);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Stars fade in higher up
      if (skyT > 0.1) {
        ctx.fillStyle = `rgba(241, 245, 249, ${skyT * 0.85})`;
        for (const s of st.stars) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Parallax mountain silhouettes at bottom
      const par = Math.min(140, st.maxHeight * 0.05);
      ctx.fillStyle = 'rgba(20, 26, 46, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H);
      ctx.lineTo(0, 440 + par);
      ctx.lineTo(115, 340 + par);
      ctx.lineTo(235, 425 + par);
      ctx.lineTo(355, 310 + par);
      ctx.lineTo(CANVAS_W, 430 + par);
      ctx.lineTo(CANVAS_W, CANVAS_H);
      ctx.closePath();
      ctx.fill();

      // World space
      ctx.save();
      ctx.translate(0, -st.cameraY);

      // Altitude milestone lines every 50m
      const startM = Math.max(50, Math.floor((500 - (st.cameraY + CANVAS_H)) / 500) * 50);
      for (let m = startM; m < startM + 150; m += 50) {
        const my = 500 - m * 10;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, my);
        ctx.lineTo(CANVAS_W, my);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${m}m`, 10, my - 5);
      }

      // Platforms
      for (const pl of st.platforms) {
        if (pl.broken) continue;
        if (pl.kind === 'stone') {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6);
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.roundRect(pl.x + 2, pl.y, pl.w - 4, 5, [6, 6, 2, 2]);
          ctx.fill();
        } else if (pl.kind === 'moving') {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6);
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (pl.kind === 'crumble') {
          ctx.fillStyle = '#93c5fd';
          ctx.beginPath();
          ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6);
          ctx.fill();
          ctx.strokeStyle = '#1e3a8a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(pl.x + pl.w * 0.35, pl.y);
          ctx.lineTo(pl.x + pl.w * 0.5, pl.y + pl.h);
          ctx.stroke();
        } else if (pl.kind === 'spring') {
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6);
          ctx.fill();
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(pl.x + pl.w / 2 - 12, pl.y - 6, 24, 7);
        }
      }

      // Player climber
      const p = st.player;
      ctx.save();
      ctx.translate(p.x, p.y);
      // backpack
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(-17, -6, 12, 22, 4);
      ctx.fill();
      // jacket
      ctx.fillStyle = '#ff5c28';
      ctx.beginPath();
      ctx.roundRect(-11, -8, 22, 26, 8);
      ctx.fill();
      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 2;
      ctx.stroke();
      // head + beanie
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -16, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.arc(0, -19, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -30, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // Snow overlay
      ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
      for (const fl of st.snow) {
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const onCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    inputRef.current.dragX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
  };

  return (
    <GameShell
      title="Zirve"
      subtitle="Taş, buz ve yaylı platformlarla bulutların üstüne tırman"
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums pr-1">
          <span className="text-[#93c5fd] font-semibold">{altitude}m</span>
          <span className="text-[#94a3b8] hidden sm:inline">Rekor: {best}m</span>
        </div>
      }
    >
      <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-5 gap-3 bg-[#090d16]">
        <div className="w-full max-w-[440px] flex items-center justify-between text-xs text-[#b8c4d9] px-1 tabular-nums">
          <span>
            Yükseklik: <strong className="text-[#f8fafc]">{altitude}m</strong>
          </span>
          <span>Zirve Rekoru: {best}m</span>
        </div>

        <div className="relative w-full max-w-[440px] aspect-[460/620] max-h-[68dvh] rounded-2xl overflow-hidden border border-[#2a3852] shadow-2xl bg-[#162038]">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={onCanvasPointer}
            onPointerMove={(e) => {
              if (e.buttons > 0) onCanvasPointer(e);
            }}
            onPointerUp={() => {
              inputRef.current.dragX = null;
            }}
            onPointerLeave={() => {
              inputRef.current.dragX = null;
            }}
            className="w-full h-full block touch-none"
          />

          {phase === 'menu' && (
            <div className="absolute inset-0 bg-[#0b1222]/78 flex flex-col items-center justify-center text-center p-6 gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#38bdf8]/15 border border-[#38bdf8]/45 flex items-center justify-center">
                <Mountain className="w-6 h-6 text-[#7dd3fc]" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <h3 className="font-display text-3xl font-extrabold text-[#f1f5f9]">Zirve</h3>
                <p className="text-sm text-[#cbd5e1]">
                  Otomatik zıplayan tırmanıcıyı yönlendirerek yüksel.{' '}
                  <strong className="text-[#4ade80]">Yeşil yaylar</strong> fırlatır,{' '}
                  <strong className="text-[#93c5fd]">buz rafları</strong> kırılır,{' '}
                  <strong className="text-[#fbbf24]">sarı teleferikler</strong> hareket eder!
                </p>
              </div>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[46px] px-7 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                Tırmanışa Başla
              </button>
              <p className="text-xs text-[#94a3b8]">A / D · Ok Tuşları veya sürükle</p>
            </div>
          )}

          {phase === 'gameover' && (
            <div className="absolute inset-0 bg-[#0b1222]/85 flex flex-col items-center justify-center text-center p-6 gap-4">
              <h3 className="font-display text-3xl font-extrabold text-[#93c5fd]">
                {altitude}m Noktasında Kaldın
              </h3>
              <p className="text-sm text-[#cbd5e1] tabular-nums">
                Zirve Rekoru: <strong className="text-[#fde047]">{best}m</strong>
              </p>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[46px] px-7 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Yeniden Tırman
              </button>
            </div>
          )}
        </div>

        {/* Touch Left / Right controls */}
        <div className="w-full max-w-[440px] grid grid-cols-2 gap-3">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              inputRef.current.left = true;
            }}
            onPointerUp={() => {
              inputRef.current.left = false;
            }}
            onPointerLeave={() => {
              inputRef.current.left = false;
            }}
            aria-label="Sola git"
            className="min-h-[50px] rounded-xl bg-[#141d2e] active:bg-[#243452] border border-[#2a3852] flex items-center justify-center gap-2 text-sm text-[#e2e8f0] touch-none cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Sol</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              inputRef.current.right = true;
            }}
            onPointerUp={() => {
              inputRef.current.right = false;
            }}
            onPointerLeave={() => {
              inputRef.current.right = false;
            }}
            aria-label="Sağa git"
            className="min-h-[50px] rounded-xl bg-[#141d2e] active:bg-[#243452] border border-[#2a3852] flex items-center justify-center gap-2 text-sm text-[#e2e8f0] touch-none cursor-pointer"
          >
            <span>Sağ</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </GameShell>
  );
}
