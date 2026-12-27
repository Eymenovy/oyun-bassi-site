import { useEffect, useState } from 'react';
import {
  Play,
  RotateCw,
  Milk,
  Croissant,
  Coffee,
  Apple,
  Egg,
  PackagePlus,
  Heart,
  Sparkles,
  Clock,
} from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const BEST_KEY = 'oyun_bassi_dolapta_esnaf_best_v1';

type ItemId = 'ayran' | 'simit' | 'cay' | 'domates' | 'yumurta' | 'gazoz';

interface ShelfItem {
  id: ItemId;
  name: string;
  price: number;
  maxStock: number;
  accent: string;
}

const ITEMS: ShelfItem[] = [
  { id: 'ayran', name: 'Ayran', price: 15, maxStock: 5, accent: '#60a5fa' },
  { id: 'simit', name: 'Simit', price: 18, maxStock: 5, accent: '#f59e0b' },
  { id: 'cay', name: 'Çay', price: 24, maxStock: 5, accent: '#ef4444' },
  { id: 'domates', name: 'Domates', price: 20, maxStock: 5, accent: '#fb7185' },
  { id: 'yumurta', name: 'Yumurta', price: 32, maxStock: 4, accent: '#fde68a' },
  { id: 'gazoz', name: 'Gazoz', price: 22, maxStock: 5, accent: '#34d399' },
];

const CUSTOMER_NAMES = [
  'Ayşe Teyze',
  'Mehmet Abi',
  'Selin',
  'Hasan Amca',
  'Efe',
  'Zeynep',
  'Kemal Usta',
  'Deniz',
];

const DIALOGUES = [
  'Kolay gelsin usta!',
  'Tazeyse alayım.',
  'Acelem var biraz!',
  'Mahallenin en iyisi!',
  'Şöyle soğuğundan olsun.',
];

interface Customer {
  id: number;
  name: string;
  line: string;
  order: ItemId[];
  fulfilled: ItemId[];
  patience: number; // 0..100
  drainRate: number;
}

function ItemGlyph({ id, className = 'w-6 h-6' }: { id: ItemId; className?: string }) {
  switch (id) {
    case 'ayran':
      return <Milk className={className} />;
    case 'simit':
      return <Croissant className={className} />;
    case 'cay':
      return <Coffee className={className} />;
    case 'domates':
      return <Apple className={className} />;
    case 'yumurta':
      return <Egg className={className} />;
    case 'gazoz':
      return <Sparkles className={className} />;
  }
}

export function DolaptaEsnafGame({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<'title' | 'playing' | 'over'>('title');
  const [cash, setCash] = useState(0);
  const [bestCash, setBestCash] = useState(() => {
    try {
      return Number(localStorage.getItem(BEST_KEY) || '0');
    } catch {
      return 0;
    }
  });
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(75);
  const [servedCount, setServedCount] = useState(0);
  const [stock, setStock] = useState<Record<ItemId, number>>({
    ayran: 5,
    simit: 5,
    cay: 5,
    domates: 5,
    yumurta: 4,
    gazoz: 5,
  });
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 950);
  };

  const spawnCustomer = (elapsedRatio = 0): Customer => {
    const count = elapsedRatio > 0.35 && Math.random() > 0.45 ? 2 : 1;
    const order: ItemId[] = [];
    for (let i = 0; i < count; i++) {
      order.push(ITEMS[Math.floor(Math.random() * ITEMS.length)].id);
    }
    return {
      id: Date.now() + Math.random(),
      name: CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
      line: DIALOGUES[Math.floor(Math.random() * DIALOGUES.length)],
      order,
      fulfilled: [],
      patience: 100,
      drainRate: 8.5 + elapsedRatio * 7.5 + count * 1.4,
    };
  };

  const startGame = () => {
    sfx.click();
    setCash(0);
    setLives(3);
    setCombo(0);
    setTimeLeft(75);
    setServedCount(0);
    setStock({
      ayran: 5,
      simit: 5,
      cay: 5,
      domates: 5,
      yumurta: 4,
      gazoz: 5,
    });
    setCustomer(spawnCustomer(0));
    setPhase('playing');
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 0.1) {
          setPhase('over');
          return 0;
        }
        return Math.max(0, t - 0.1);
      });

      setCustomer((prev) => {
        if (!prev) return prev;
        const nextPat = prev.patience - prev.drainRate * 0.1;
        if (nextPat <= 0) {
          sfx.error();
          setCombo(0);
          setLives((l) => {
            if (l <= 1) {
              setPhase('over');
              return 0;
            }
            return l - 1;
          });
          flashToast('Müşteri sabrını yitirdi!');
          return spawnCustomer(1 - timeLeft / 75);
        }
        return { ...prev, patience: nextPat };
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase, timeLeft]);

  useEffect(() => {
    if (phase === 'over' && cash > bestCash) {
      setBestCash(cash);
      try {
        localStorage.setItem(BEST_KEY, String(cash));
      } catch {
        // Ignore storage error
      }
      sfx.success();
    }
  }, [phase, cash, bestCash]);

  const handlePickItem = (item: ShelfItem) => {
    if (phase !== 'playing' || !customer) return;

    if (stock[item.id] <= 0) {
      sfx.error();
      flashToast(`${item.name} bitti! Rafı doldur.`);
      return;
    }

    // Check if customer still needs this item
    const neededCount = customer.order.filter((x) => x === item.id).length;
    const givenCount = customer.fulfilled.filter((x) => x === item.id).length;
    if (givenCount >= neededCount) {
      sfx.error();
      setCombo(0);
      setCustomer((prev) => (prev ? { ...prev, patience: Math.max(5, prev.patience - 14) } : null));
      flashToast('Yanlış ürün!');
      return;
    }

    sfx.coin();
    setStock((s) => ({ ...s, [item.id]: s[item.id] - 1 }));
    const nextFulfilled = [...customer.fulfilled, item.id];

    if (nextFulfilled.length >= customer.order.length) {
      const tip = Math.floor(combo * 4 + (customer.patience > 65 ? 10 : 0));
      const orderTotal = customer.order.reduce(
        (sum, id) => sum + (ITEMS.find((i) => i.id === id)?.price ?? 15),
        0
      );
      const earned = orderTotal + tip;
      setCash((c) => c + earned);
      setCombo((c) => c + 1);
      setServedCount((s) => s + 1);
      flashToast(`+${earned} TL ${tip > 0 ? `(Bahşiş +${tip})` : ''}`);
      setCustomer(spawnCustomer(1 - timeLeft / 75));
    } else {
      setCustomer({ ...customer, fulfilled: nextFulfilled });
    }
  };

  const handleRestock = (item: ShelfItem) => {
    if (phase !== 'playing') return;
    if (stock[item.id] >= item.maxStock) return;
    sfx.click();
    const cost = Math.max(5, Math.floor(item.price * 0.35));
    setCash((c) => Math.max(0, c - cost));
    setStock((s) => ({ ...s, [item.id]: item.maxStock }));
    flashToast(`${item.name} doldu (-${cost} TL)`);
  };

  return (
    <GameShell
      title="Dolapta Esnaf"
      subtitle="Mahalle bakkalı servis ve raf yönetimi"
      onClose={onClose}
      rightSlot={
        phase === 'playing' ? (
          <div className="hidden sm:flex items-center gap-3 px-3 h-9 rounded-xl bg-[#181e27] border border-[#283142] text-xs font-mono tabular-nums">
            <span className="text-[#5cd6a0] font-semibold">{cash} TL</span>
            <span className="text-white/25">·</span>
            <span className="flex items-center gap-1 text-[#d8dee9]">
              <Clock className="w-3.5 h-3.5 text-[#ff7a47]" />
              {Math.ceil(timeLeft)}s
            </span>
          </div>
        ) : undefined
      }
    >
      <div className="flex-1 w-full max-w-4xl mx-auto p-4 sm:p-6 flex flex-col justify-center gap-5">
        {phase === 'title' && (
          <div className="rounded-3xl bg-gradient-to-br from-[#1d1612] via-[#141820] to-[#11151d] border border-[#34261f] p-8 sm:p-12 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#ff5c28]/15 border border-[#ff5c28]/40 text-[#ff8b60] flex items-center justify-center mx-auto">
              <Milk className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#f2f4f7]">
                Dolapta Esnaf
              </h1>
              <p className="text-sm sm:text-base text-[#b4bcc8] max-w-lg mx-auto">
                Müşteriler gelip dolaptan ve raflardan sipariş veriyor. Sabırları bitmeden doğru ürünü uzat, boşalan rafları doldur ve en yüksek günlük ciroyu yap!
              </p>
            </div>
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                onClick={startGame}
                className="min-h-[50px] px-9 rounded-2xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-display text-lg font-bold flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
              >
                <Play className="w-5 h-5" fill="currentColor" />
                Dükkânı Aç
              </button>
              {bestCash > 0 && (
                <span className="text-xs font-mono text-[#9aa4b2] tabular-nums">
                  Rekor ciro: {bestCash} TL
                </span>
              )}
            </div>
          </div>
        )}

        {phase === 'playing' && customer && (
          <>
            {/* Mobile-compact telemetry bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#13171f] border border-[#232a38]">
              <div className="flex items-center gap-4 text-sm font-mono tabular-nums">
                <span className="text-[#5cd6a0] font-bold">{cash} TL</span>
                <span className="text-[#ff9b75]">Seri x{Math.max(1, combo)}</span>
                <span className="text-[#cbd5e1]">{Math.ceil(timeLeft)} sn</span>
              </div>
              <div className="flex items-center gap-1" aria-label={`Kalan sabır hakkı ${lives}`}>
                {[0, 1, 2].map((idx) => (
                  <Heart
                    key={idx}
                    className={`w-5 h-5 ${idx < lives ? 'text-[#fb7185]' : 'text-[#2c3444]'}`}
                    fill={idx < lives ? 'currentColor' : 'none'}
                  />
                ))}
              </div>
            </div>

            {/* Active Customer Counter */}
            <div className="relative rounded-3xl bg-[#181412] border border-[#3a2a20] p-5 sm:p-6 space-y-4">
              {toast && (
                <div className="absolute top-3 right-4 px-3 py-1 rounded-lg bg-[#ff5c28] text-white text-xs font-bold">
                  {toast}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#fde6cf]">
                    {customer.name}
                  </h3>
                  <p className="text-sm text-[#c7a994]">“{customer.line}”</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {customer.order.map((itemId, idx) => {
                    const spec = ITEMS.find((i) => i.id === itemId)!;
                    const givenSame = customer.fulfilled.filter((f) => f === itemId).length;
                    const orderBefore = customer.order.slice(0, idx).filter((o) => o === itemId).length;
                    const done = orderBefore < givenSame;
                    return (
                      <div
                        key={`${itemId}-${idx}`}
                        className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 text-sm font-semibold transition-all ${
                          done
                            ? 'bg-[#112419] border-[#2d6a46] text-[#86efac] line-through opacity-75'
                            : 'bg-[#261e19] border-[#ff7a47]/60 text-[#fff3e8]'
                        }`}
                      >
                        <ItemGlyph id={itemId} className="w-4 h-4" />
                        <span>{spec.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Patience gauge */}
              <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${customer.patience}%`,
                    backgroundColor:
                      customer.patience > 50
                        ? '#5cd6a0'
                        : customer.patience > 25
                          ? '#f59e0b'
                          : '#ef4444',
                  }}
                />
              </div>
            </div>

            {/* Glowing Fridge & Wooden Shelves Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {ITEMS.map((item) => {
                const qty = stock[item.id];
                const isLow = qty === 0;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 transition-colors ${
                      isLow
                        ? 'bg-[#1e1314] border-[#5f262a]'
                        : 'bg-[#131820] border-[#252d3c]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePickItem(item)}
                      className="flex-1 flex flex-col items-center justify-center gap-2 py-3 rounded-xl bg-[#1a212c] hover:bg-[#242e3e] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <div style={{ color: item.accent }}>
                        <ItemGlyph id={item.id} className="w-8 h-8" />
                      </div>
                      <div className="font-display text-base font-bold text-[#f2f4f7]">
                        {item.name}
                      </div>
                      <div className="text-xs font-mono text-[#9aa4b2] tabular-nums">
                        {item.price} TL · Stok: {qty}/{item.maxStock}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={qty >= item.maxStock}
                      onClick={() => handleRestock(item)}
                      className={`min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default ${
                        isLow
                          ? 'bg-[#ff5c28] hover:bg-[#ff7347] text-white'
                          : 'bg-[#1a202a] hover:bg-[#26303f] text-[#cbd5e1]'
                      }`}
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>Doldur (-{Math.max(5, Math.floor(item.price * 0.35))} TL)</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {phase === 'over' && (
          <div className="max-w-md w-full mx-auto rounded-3xl bg-[#13171f] border border-[#283142] p-8 text-center space-y-5">
            <h2 className="font-display text-3xl font-bold text-[#f2f4f7]">Gün Bitti!</h2>
            <div className="grid grid-cols-2 gap-3 text-left bg-[#181e28] rounded-2xl p-4 font-mono tabular-nums">
              <div>
                <div className="text-xs text-[#9aa4b2]">Ciro</div>
                <div className="text-xl font-bold text-[#5cd6a0]">{cash} TL</div>
              </div>
              <div>
                <div className="text-xs text-[#9aa4b2]">Rekor</div>
                <div className="text-xl font-bold text-[#f2f4f7]">{bestCash} TL</div>
              </div>
              <div className="col-span-2">
                <div className="text-xs text-[#9aa4b2]">Servis Edilen Müşteri</div>
                <div className="text-base font-semibold text-[#ff9b75]">{servedCount} kişi</div>
              </div>
            </div>
            <button
              type="button"
              onClick={startGame}
              className="w-full min-h-[48px] rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              Yeni Gün Başlat
            </button>
          </div>
        )}
      </div>
    </GameShell>
  );
}
