import { useCallback, useEffect, useState } from 'react';
import { Eye, ArrowRight, RotateCcw, Play, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const STORAGE_KEY = 'oyun_bassi_kat_74_best_v1';

const FLOOR_STEPS = [74, 62, 50, 38, 25, 12, 0];

type AnomalyId =
  | 'none'
  | 'elevator_shadow'
  | 'wrong_floor_led'
  | 'red_painting'
  | 'tilted_painting'
  | 'window_figure'
  | 'exit_says_kal'
  | 'extra_door'
  | 'backwards_clock'
  | 'blood_lamp'
  | 'cracked_glass';

interface AnomalyDef {
  id: AnomalyId;
  label: string;
}

const ANOMALIES: AnomalyDef[] = [
  { id: 'elevator_shadow', label: 'Asansör kapısı aralığındaki gölge' },
  { id: 'wrong_floor_led', label: 'Kat göstergesindeki bozuk sayı' },
  { id: 'red_painting', label: 'Tablodaki parlayan kırmızı gözler' },
  { id: 'tilted_painting', label: 'Ters asılmış koridor tablosu' },
  { id: 'window_figure', label: 'Yağmurlu pencerenin dışındaki siluet' },
  { id: 'exit_says_kal', label: 'Çıkış tabelasında "KAL" yazması' },
  { id: 'extra_door', label: 'Duvarda belirmiş yabancı kapı' },
  { id: 'backwards_clock', label: 'Duvar saatinin kırmızı ve ters çalışması' },
  { id: 'blood_lamp', label: 'Tavan lambasının kızıl yanması' },
  { id: 'cracked_glass', label: 'Pencere camındaki çatlaklar' },
];

interface BestRecord {
  lowestFloor: number;
  escapes: number;
}

function loadBest(): BestRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { lowestFloor: 74, escapes: 0 };
    const parsed = JSON.parse(raw) as Partial<BestRecord>;
    return {
      lowestFloor: typeof parsed.lowestFloor === 'number' ? parsed.lowestFloor : 74,
      escapes: typeof parsed.escapes === 'number' ? parsed.escapes : 0,
    };
  } catch {
    return { lowestFloor: 74, escapes: 0 };
  }
}

function saveBest(rec: BestRecord) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage errors
  }
}

function pickAnomaly(prev: AnomalyId, stepIndex: number): AnomalyId {
  // First step is always clean so the player learns the normal lobby layout
  if (stepIndex === 0) return 'none';
  const hasAnomaly = Math.random() < 0.58;
  if (!hasAnomaly) return 'none';
  const pool = ANOMALIES.map((a) => a.id).filter((id) => id !== prev);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function Kat74Game({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<'menu' | 'playing' | 'won'>('menu');
  const [step, setStep] = useState(0); // 0..6 -> FLOOR_STEPS[step]
  const [anomaly, setAnomaly] = useState<AnomalyId>('none');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pointer, setPointer] = useState({ x: 50, y: 46 });
  const [clockDeg, setClockDeg] = useState(0);
  const [best, setBest] = useState<BestRecord>(() => loadBest());
  const [mistakes, setMistakes] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockDeg((d) => (d + 12) % 360);
    }, 380);
    return () => window.clearInterval(id);
  }, []);

  const currentFloor = FLOOR_STEPS[step];

  const startGame = useCallback(() => {
    setStep(0);
    setAnomaly('none');
    setMistakes(0);
    setFeedback({ ok: true, text: 'İlk kat normal görünüyor. Odayı aklında tut!' });
    setPhase('playing');
    sfx.click();
    setTimeout(() => setFeedback(null), 2400);
  }, []);

  const decide = (claimedAnomaly: boolean) => {
    if (phase !== 'playing' || feedback) return;
    const actuallyAnomaly = anomaly !== 'none';
    const isCorrect = claimedAnomaly === actuallyAnomaly;

    if (isCorrect) {
      sfx.success();
      const nextStep = step + 1;
      const nextFloor = FLOOR_STEPS[Math.min(nextStep, FLOOR_STEPS.length - 1)];
      const prevBest = loadBest();
      const updated: BestRecord = {
        lowestFloor: Math.min(prevBest.lowestFloor, nextFloor),
        escapes: nextStep >= FLOOR_STEPS.length - 1 ? prevBest.escapes + 1 : prevBest.escapes,
      };
      saveBest(updated);
      setBest(updated);

      if (nextStep >= FLOOR_STEPS.length - 1) {
        setStep(FLOOR_STEPS.length - 1);
        setPhase('won');
        return;
      }

      setFeedback({
        ok: true,
        text: actuallyAnomaly ? 'Doğru! Anomaliyi fark edip geri döndün.' : 'Doğru! Koridor temizdi.',
      });
      setTimeout(() => {
        setFeedback(null);
        setStep(nextStep);
        setAnomaly((prev) => pickAnomaly(prev, nextStep));
      }, 950);
    } else {
      sfx.error();
      const def = ANOMALIES.find((a) => a.id === anomaly);
      setMistakes((m) => m + 1);
      setFeedback({
        ok: false,
        text: actuallyAnomaly
          ? `Gözünden kaçtı: ${def?.label ?? 'Anomali vardı'}. Kat 74'e döndün!`
          : 'Yanlış alarm! Koridor tamamen temizdi. Kat 74\'e döndün!',
      });
      setTimeout(() => {
        setFeedback(null);
        setStep(0);
        setAnomaly('none');
      }, 2100);
    }
  };

  const handleSceneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    setPointer({ x, y });
  };

  const isBloodLamp = anomaly === 'blood_lamp';
  const isWrongLed = anomaly === 'wrong_floor_led';
  const isBackwardsClock = anomaly === 'backwards_clock';

  return (
    <GameShell
      title="Kat 74"
      subtitle="Anomali varsa Geri Dön · Yoksa Devam Et · Hedef Kat 0"
      onClose={onClose}
      rightSlot={
        <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums pr-1">
          <span className="text-[#93c5fd] font-semibold">Kat {currentFloor}</span>
          <span className="text-[#94a3b8] hidden sm:inline">Kaçış: {best.escapes}</span>
        </div>
      }
    >
      <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-5 gap-3 bg-[#05070a]">
        <div className="w-full max-w-[860px] flex items-center justify-between text-xs text-[#94a3b8] px-1 tabular-nums">
          <span>
            Hedef: <strong className="text-[#e2e8f0]">Kat 0</strong> · Hata:{' '}
            <strong className="text-[#fca5a5]">{mistakes}</strong>
          </span>
          <span>
            En İyi: Kat {best.lowestFloor} · Toplam Kaçış: {best.escapes}
          </span>
        </div>

        {/* Interactive Corridor Scene */}
        <div
          onPointerMove={handleSceneMove}
          className="relative w-full max-w-[860px] aspect-[16/9] rounded-2xl overflow-hidden border border-[#1f2a37] shadow-2xl bg-[#0b1017] cursor-crosshair touch-none"
        >
          <svg viewBox="0 0 800 450" className="w-full h-full block">
            <defs>
              <linearGradient id="k74-wall" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isBloodLamp ? '#260b0f' : '#161e29'} />
                <stop offset="100%" stopColor={isBloodLamp ? '#120608' : '#0e141c'} />
              </linearGradient>
              <linearGradient id="k74-floor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#121821" />
                <stop offset="100%" stopColor="#080b10" />
              </linearGradient>
              <linearGradient id="k74-brass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7c6340" />
                <stop offset="50%" stopColor="#4f3e27" />
                <stop offset="100%" stopColor="#2e2315" />
              </linearGradient>
              <linearGradient id="k74-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0a1628" />
                <stop offset="100%" stopColor="#1a2c44" />
              </linearGradient>
            </defs>

            {/* Ceiling & Walls */}
            <rect x="0" y="0" width="800" height="330" fill="url(#k74-wall)" />
            {/* Perspective floor */}
            <polygon points="0,330 800,330 800,450 0,450" fill="url(#k74-floor)" />
            <line x1="0" y1="330" x2="800" y2="330" stroke="#253142" strokeWidth="3" />
            {/* Floor tile perspective lines */}
            <g stroke="rgba(148,163,184,0.08)" strokeWidth="1.5">
              <line x1="160" y1="330" x2="-40" y2="450" />
              <line x1="300" y1="330" x2="210" y2="450" />
              <line x1="500" y1="330" x2="590" y2="450" />
              <line x1="640" y1="330" x2="840" y2="450" />
              <line x1="0" y1="372" x2="800" y2="372" />
              <line x1="0" y1="418" x2="800" y2="418" />
            </g>

            {/* Ceiling fluorescent tube */}
            <rect
              x="275"
              y="22"
              width="250"
              height="12"
              rx="6"
              fill={isBloodLamp ? '#ff2a3c' : '#d8e9ff'}
            />
            <ellipse
              cx="400"
              cy="40"
              rx="230"
              ry="42"
              fill={isBloodLamp ? 'rgba(255,42,60,0.28)' : 'rgba(186,216,255,0.12)'}
            />

            {/* Wall Window (left) */}
            <g transform="translate(65, 95)">
              <rect x="0" y="0" width="150" height="195" rx="4" fill="url(#k74-sky)" stroke="#2d3b4e" strokeWidth="6" />
              {/* City skyline */}
              <rect x="12" y="120" width="24" height="75" fill="#070d16" />
              <rect x="44" y="95" width="32" height="100" fill="#060b12" />
              <rect x="86" y="110" width="26" height="85" fill="#070d16" />
              <rect x="116" y="130" width="22" height="65" fill="#060b12" />
              {/* Tiny distant lights */}
              <g fill="#facc15" opacity="0.55">
                <rect x="50" y="108" width="3" height="3" />
                <rect x="60" y="122" width="3" height="3" />
                <rect x="95" y="125" width="3" height="3" />
                <rect x="20" y="140" width="3" height="3" />
              </g>
              {/* Mullions */}
              <line x1="75" y1="0" x2="75" y2="195" stroke="#2d3b4e" strokeWidth="4" />
              <line x1="0" y1="98" x2="150" y2="98" stroke="#2d3b4e" strokeWidth="4" />

              {anomaly === 'window_figure' && (
                <g opacity="0.92">
                  <ellipse cx="110" cy="110" rx="14" ry="18" fill="#030406" />
                  <path d="M88 195 Q92 135 110 132 Q128 135 132 195 Z" fill="#030406" />
                  <circle cx="105" cy="108" r="2.2" fill="#e2e8f0" />
                  <circle cx="115" cy="108" r="2.2" fill="#e2e8f0" />
                </g>
              )}

              {anomaly === 'cracked_glass' && (
                <g stroke="rgba(226,232,240,0.85)" strokeWidth="1.8" fill="none">
                  <path d="M48 62 L78 88 L112 72" />
                  <path d="M78 88 L64 134 L42 158" />
                  <path d="M78 88 L108 122 L126 118" />
                  <path d="M78 88 L82 40 L96 18" />
                </g>
              )}
            </g>

            {/* Wall Clock */}
            <g transform="translate(268, 128)">
              <circle
                cx="0"
                cy="0"
                r="26"
                fill={isBackwardsClock ? '#2b0d12' : '#111827'}
                stroke={isBackwardsClock ? '#ef4444' : '#64748b'}
                strokeWidth="3.5"
              />
              <line
                x1="0"
                y1="0"
                x2={Math.cos(((isBackwardsClock ? -clockDeg : clockDeg) - 90) * (Math.PI / 180)) * 18}
                y2={Math.sin(((isBackwardsClock ? -clockDeg : clockDeg) - 90) * (Math.PI / 180)) * 18}
                stroke={isBackwardsClock ? '#f87171' : '#e2e8f0'}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="0"
                y1="0"
                x2={Math.cos(((isBackwardsClock ? -clockDeg * 0.2 : 120) - 90) * (Math.PI / 180)) * 12}
                y2={Math.sin(((isBackwardsClock ? -clockDeg * 0.2 : 120) - 90) * (Math.PI / 180)) * 12}
                stroke={isBackwardsClock ? '#fca5a5' : '#94a3b8'}
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="0" cy="0" r="2.5" fill="#cbd5e1" />
            </g>

            {/* Central Elevator Frame */}
            <g transform="translate(320, 108)">
              {/* Floor LED Display above elevator */}
              <rect x="46" y="-36" width="68" height="24" rx="4" fill="#05070a" stroke="#334155" strokeWidth="2" />
              <text
                x="80"
                y="-19"
                textAnchor="middle"
                fill={isWrongLed ? '#ff334b' : '#f59e0b'}
                fontFamily="monospace"
                fontWeight="bold"
                fontSize="15"
              >
                {isWrongLed ? '??' : String(currentFloor).padStart(2, '0')}
              </text>

              {/* Outer frame */}
              <rect x="-8" y="-8" width="176" height="230" fill="#1e293b" stroke="#3b4a5e" strokeWidth="3" />
              {/* Left & right brass doors */}
              <rect
                x="0"
                y="0"
                width={anomaly === 'elevator_shadow' ? 68 : 79}
                height="222"
                fill="url(#k74-brass)"
                stroke="#1c150c"
                strokeWidth="1.5"
              />
              <rect
                x={anomaly === 'elevator_shadow' ? 92 : 81}
                y="0"
                width={anomaly === 'elevator_shadow' ? 68 : 79}
                height="222"
                fill="url(#k74-brass)"
                stroke="#1c150c"
                strokeWidth="1.5"
              />
              {/* Dark gap & peeking shadow when anomalous */}
              {anomaly === 'elevator_shadow' && (
                <g>
                  <rect x="68" y="0" width="24" height="222" fill="#020305" />
                  <circle cx="80" cy="86" r="2.2" fill="#ef4444" />
                  <ellipse cx="80" cy="130" rx="8" ry="42" fill="#090c12" />
                </g>
              )}
              {/* Call button panel */}
              <rect x="180" y="102" width="16" height="38" rx="3" fill="#111827" stroke="#475569" strokeWidth="1.5" />
              <circle cx="188" cy="115" r="3" fill="#64748b" />
              <circle cx="188" cy="128" r="3" fill="#f59e0b" />
            </g>

            {/* Framed Painting on right wall */}
            <g
              transform={`translate(565, 130) ${
                anomaly === 'tilted_painting' ? 'rotate(180 42 52)' : ''
              }`}
            >
              <rect x="0" y="0" width="84" height="104" fill="#111827" stroke="#785a32" strokeWidth="5" />
              <rect x="12" y="14" width="60" height="76" fill="#1e293b" />
              <circle cx="42" cy="44" r="14" fill="#334155" />
              <path d="M22 90 Q24 62 42 62 Q60 62 62 90 Z" fill="#283548" />
              {anomaly === 'red_painting' && (
                <>
                  <circle cx="37" cy="42" r="2.8" fill="#ff2a3c" />
                  <circle cx="47" cy="42" r="2.8" fill="#ff2a3c" />
                </>
              )}
            </g>

            {/* Exit Sign */}
            <g transform="translate(690, 92)">
              <rect
                x="0"
                y="0"
                width="68"
                height="26"
                rx="3"
                fill={anomaly === 'exit_says_kal' ? '#7f1d1d' : '#14532d'}
                stroke={anomaly === 'exit_says_kal' ? '#f87171' : '#4ade80'}
                strokeWidth="2"
              />
              <text
                x="34"
                y="18"
                textAnchor="middle"
                fill={anomaly === 'exit_says_kal' ? '#fecaca' : '#bbf7d0'}
                fontFamily="system-ui, sans-serif"
                fontWeight="bold"
                fontSize="12"
              >
                {anomaly === 'exit_says_kal' ? 'KAL' : 'ÇIKIŞ'}
              </text>
            </g>

            {/* Extra Mystery Door (only when anomalous) */}
            {anomaly === 'extra_door' ? (
              <g transform="translate(684, 145)">
                <rect x="0" y="0" width="80" height="185" fill="#1f1414" stroke="#523333" strokeWidth="4" />
                <circle cx="14" cy="96" r="4.5" fill="#a8a29e" />
                <text x="40" y="54" textAnchor="middle" fill="#fca5a5" fontSize="13" fontWeight="bold">
                  74B
                </text>
              </g>
            ) : (
              /* Normal Potted Plant */
              <g transform="translate(708, 240)">
                <polygon points="8,58 38,58 33,90 13,90" fill="#475569" />
                <path d="M23 58 C12 36, 4 24, 10 10 C18 22, 22 36, 23 58 Z" fill="#1e4635" />
                <path d="M23 58 C34 32, 42 20, 38 6 C29 18, 25 36, 23 58 Z" fill="#255a44" />
                <path d="M23 58 C16 28, 22 10, 24 0 C29 16, 28 34, 23 58 Z" fill="#1b3f30" />
              </g>
            )}
          </svg>

          {/* Subtle flashlight spotlight overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(circle 220px at ${pointer.x}% ${pointer.y}%, rgba(255,250,235,0.06) 0%, rgba(2,4,8,0.52) 62%, rgba(2,4,8,0.78) 100%)`,
            }}
          />

          {/* Feedback banner */}
          {feedback && (
            <div
              className={`absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl border text-xs sm:text-sm font-medium text-center max-w-[90%] ${
                feedback.ok
                  ? 'bg-[#0b2319]/92 border-[#22c55e]/50 text-[#bbf7d0]'
                  : 'bg-[#2a0c0e]/92 border-[#ef4444]/60 text-[#fecaca]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Menu overlay */}
          {phase === 'menu' && (
            <div className="absolute inset-0 bg-[#05070a]/82 flex flex-col items-center justify-center text-center p-6 gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#3b82f6]/15 border border-[#3b82f6]/40 flex items-center justify-center">
                <Eye className="w-6 h-6 text-[#93c5fd]" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#f1f5f9]">
                  Kat 74
                </h3>
                <p className="text-sm text-[#94a3b8]">
                  Her katı fenerinle incele. İlk kat normaldir. Sonraki katlarda tuhaf bir değişiklik
                  görürsen <strong className="text-[#fca5a5]">Anomali · Geri Dön</strong>, her şey
                  normal ise <strong className="text-[#86efac]">Temiz · Devam Et</strong> seç.
                </p>
              </div>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[46px] px-7 rounded-xl bg-[#3b82f6] hover:bg-[#60a5fa] text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                İncelemeye Başla
              </button>
            </div>
          )}

          {/* Victory overlay */}
          {phase === 'won' && (
            <div className="absolute inset-0 bg-[#07130f]/90 flex flex-col items-center justify-center text-center p-6 gap-4">
              <CheckCircle2 className="w-12 h-12 text-[#4ade80]" />
              <div className="space-y-1.5 max-w-md">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#bbf7d0]">
                  Kat 0 — Kurtuldun!
                </h3>
                <p className="text-sm text-[#cbd5e1] tabular-nums">
                  Bütün anomalileri yakalayıp lobiye ulaştın. Hata sayısı:{' '}
                  <strong className="text-white">{mistakes}</strong> · Toplam kaçış:{' '}
                  <strong className="text-white">{best.escapes}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={startGame}
                className="min-h-[46px] px-7 rounded-xl bg-[#22c55e] hover:bg-[#4ade80] text-[#052e16] font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Tekrar Oyna
              </button>
            </div>
          )}
        </div>

        {/* Decision Controls */}
        <div className="w-full max-w-[860px] grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={phase !== 'playing' || Boolean(feedback)}
            onClick={() => decide(true)}
            className="min-h-[54px] px-5 rounded-2xl bg-[#2a1215] hover:bg-[#3a171c] disabled:opacity-45 border border-[#7f1d1d] text-[#fecaca] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <ShieldAlert className="w-4 h-4 text-[#f87171]" />
            <span>Anomali Var · Geri Dön</span>
          </button>

          <button
            type="button"
            disabled={phase !== 'playing' || Boolean(feedback)}
            onClick={() => decide(false)}
            className="min-h-[54px] px-5 rounded-2xl bg-[#0d2419] hover:bg-[#133524] disabled:opacity-45 border border-[#166534] text-[#bbf7d0] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <span>Koridor Temiz · Devam Et</span>
            <ArrowRight className="w-4 h-4 text-[#4ade80]" />
          </button>
        </div>
      </div>
    </GameShell>
  );
}
