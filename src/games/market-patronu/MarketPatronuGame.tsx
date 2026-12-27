import { useEffect, useRef, useState } from 'react';
import {
  Play,
  RotateCw,
  ShoppingBasket,
  Users,
  TrendingUp,
  Package,
  Store,
  Minus,
  Plus,
} from 'lucide-react';
import { GameShell } from '../shared/GameShell';
import { sfx } from '../shared/sfx';

const BEST_KEY = 'oyun_bassi_market_patronu_best_v1';

interface DeptState {
  id: string;
  name: string;
  stock: number;
  maxStock: number;
  cost: number;
  price: number;
  fairPrice: number;
  soldTotal: number;
}

const INITIAL_DEPTS: DeptState[] = [
  { id: 'manav', name: 'Manav Reyonu', stock: 18, maxStock: 30, cost: 14, price: 24, fairPrice: 24, soldTotal: 0 },
  { id: 'firin', name: 'Sıcak Fırın', stock: 16, maxStock: 30, cost: 10, price: 18, fairPrice: 18, soldTotal: 0 },
  { id: 'sut', name: 'Süt & Şarküteri', stock: 14, maxStock: 26, cost: 28, price: 42, fairPrice: 44, soldTotal: 0 },
  { id: 'icecek', name: 'İçecek Dolabı', stock: 18, maxStock: 30, cost: 12, price: 20, fairPrice: 20, soldTotal: 0 },
];

export function MarketPatronuGame({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<'title' | 'playing'>('title');
  const [cash, setCash] = useState(420);
  const [bestCash, setBestCash] = useState(() => {
    try {
      return Number(localStorage.getItem(BEST_KEY) || '420');
    } catch {
      return 420;
    }
  });
  const [day, setDay] = useState(1);
  const [reputation, setReputation] = useState(72);
  const [staffCount, setStaffCount] = useState(1);
  const [autoRestock, setAutoRestock] = useState(false);
  const [depts, setDepts] = useState<DeptState[]>(INITIAL_DEPTS);
  const [lastLog, setLastLog] = useState('Müşteriler içeri giriyor, fiyatları dengede tut!');

  const simRef = useRef({
    cash: 420,
    bestCash: 420,
    reputation: 72,
    staffCount: 1,
    autoRestock: false,
    depts: INITIAL_DEPTS,
  });

  useEffect(() => {
    simRef.current = { cash, bestCash, reputation, staffCount, autoRestock, depts };
  }, [cash, bestCash, reputation, staffCount, autoRestock, depts]);

  const start = () => {
    sfx.click();
    setCash(420);
    setDay(1);
    setReputation(72);
    setStaffCount(1);
    setAutoRestock(false);
    setDepts(INITIAL_DEPTS.map((d) => ({ ...d })));
    setLastLog('Pazartesi sabahı, kasa açıldı!');
    setPhase('playing');
  };

  // Live simulation tick: customers browse, buy based on price fairness, reputation shifts
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      const snap = simRef.current;
      let earned = 0;
      let missed = 0;
      let happy = 0;
      let spent = 0;

      const nextDepts = snap.depts.map((dept) => {
        let curStock = dept.stock;
        if (snap.autoRestock && curStock <= 5 && snap.cash - spent >= dept.cost * 8) {
          curStock = Math.min(dept.maxStock, curStock + 8);
          spent += dept.cost * 8;
        }
        const priceRatio = dept.price / dept.fairPrice;
        const demandChance = Math.max(
          0.08,
          Math.min(0.92, (0.48 + snap.reputation / 200 + snap.staffCount * 0.06) * (1.75 - priceRatio))
        );

        let soldNow = 0;
        if (Math.random() < demandChance) {
          const want = Math.min(curStock, 1 + (snap.staffCount > 2 ? 1 : 0));
          if (want > 0) {
            soldNow = want;
            curStock -= want;
            earned += want * dept.price;
            if (priceRatio <= 1.05) happy += 1;
          } else {
            missed += 1;
          }
        }
        return { ...dept, stock: curStock, soldTotal: dept.soldTotal + soldNow };
      });

      setDay((d) => d + 0.08);
      setDepts(nextDepts);

      if (earned > 0 || spent > 0) {
        const nextCash = Math.max(0, snap.cash + earned - spent);
        setCash(nextCash);
        if (nextCash > snap.bestCash) {
          setBestCash(nextCash);
          try {
            localStorage.setItem(BEST_KEY, String(nextCash));
          } catch {
            // ignore
          }
        }
      }
      if (missed > 0 || happy > 0) {
        setReputation(Math.max(15, Math.min(100, snap.reputation + happy * 0.8 - missed * 1.8)));
      }
      if (missed > 0) {
        setLastLog('Bazı raflar boş kaldı — stok siparişi ver!');
      } else if (earned > 55) {
        setLastLog(`Yoğun alışveriş! +${earned} TL satış yapıldı.`);
      }
    }, 1150);

    return () => window.clearInterval(timer);
  }, [phase]);

  const restockDept = (id: string) => {
    const dept = depts.find((d) => d.id === id);
    if (!dept) return;
    const room = dept.maxStock - dept.stock;
    if (room <= 0) return;
    const buyQty = Math.min(room, 10);
    const totalCost = buyQty * dept.cost;
    if (cash < totalCost) {
      sfx.error();
      setLastLog(`Yetersiz bakiye! ${totalCost} TL gerekiyor.`);
      return;
    }
    sfx.coin();
    setCash((c) => c - totalCost);
    setDepts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, stock: d.stock + buyQty } : d))
    );
    setLastLog(`${dept.name} için +${buyQty} adet ürün alındı (-${totalCost} TL).`);
  };

  const adjustPrice = (id: string, delta: number) => {
    sfx.click();
    setDepts((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, price: Math.max(d.cost + 2, Math.min(d.fairPrice * 2, d.price + delta)) } : d
      )
    );
  };

  const hireStaff = () => {
    const cost = staffCount * 220;
    if (cash < cost) {
      sfx.error();
      setLastLog(`Yeni personel için ${cost} TL gerekli.`);
      return;
    }
    sfx.success();
    setCash((c) => c - cost);
    setStaffCount((s) => s + 1);
    setLastLog('Yeni kasiyer işe alındı! Satış hızı arttı.');
  };

  const upgradeShelves = () => {
    const cost = 300;
    if (cash < cost) {
      sfx.error();
      setLastLog('Raf büyütme için 300 TL gerekli.');
      return;
    }
    sfx.success();
    setCash((c) => c - cost);
    setDepts((prev) => prev.map((d) => ({ ...d, maxStock: d.maxStock + 12 })));
    setLastLog('Tüm reyonların raf kapasitesi +12 artırıldı!');
  };

  const enableAuto = () => {
    if (autoRestock) return;
    if (cash < 480) {
      sfx.error();
      setLastLog('Otomatik tedarikçi için 480 TL gerekli.');
      return;
    }
    sfx.success();
    setCash((c) => c - 480);
    setAutoRestock(true);
    setLastLog('Otomatik tedarik devrede! Boşalan raflar kendisi dolacak.');
  };

  return (
    <GameShell
      title="Market Patronu"
      subtitle="Fiyatlandırma, stok ve büyüme stratejisi"
      onClose={onClose}
      rightSlot={
        phase === 'playing' ? (
          <div className="hidden sm:flex items-center gap-3 px-3 h-9 rounded-xl bg-[#181e27] border border-[#283142] text-xs font-mono tabular-nums">
            <span className="text-[#5cd6a0] font-bold">{cash} TL</span>
            <span className="text-white/25">·</span>
            <span className="text-[#d8dee9]">Gün {Math.floor(day)}</span>
          </div>
        ) : undefined
      }
    >
      <div className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-6 flex flex-col justify-center gap-5">
        {phase === 'title' && (
          <div className="rounded-3xl bg-gradient-to-br from-[#131d1a] via-[#131720] to-[#11151d] border border-[#243730] p-8 sm:p-12 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#34d399]/15 border border-[#34d399]/35 text-[#5cd6a0] flex items-center justify-center mx-auto">
              <Store className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#f2f4f7]">
                Market Patronu
              </h1>
              <p className="text-sm sm:text-base text-[#b4bcc8] max-w-lg mx-auto">
                Dört reyonu yönet, fiyatları akıllıca ayarla, stokları doldur, kasiyer işe al ve küçük marketini mahallenin devine dönüştür.
              </p>
            </div>
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                onClick={start}
                className="min-h-[50px] px-9 rounded-2xl bg-[#ff5c28] hover:bg-[#ff7347] text-white font-display text-lg font-bold flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5" fill="currentColor" />
                İşletmeyi Başlat
              </button>
              <span className="text-xs font-mono text-[#9aa4b2] tabular-nums">
                En yüksek kasa: {bestCash} TL
              </span>
            </div>
          </div>
        )}

        {phase === 'playing' && (
          <>
            {/* Summary strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#13171f] border border-[#232a38] p-4">
                <div className="text-xs text-[#9aa4b2]">Kasa</div>
                <div className="font-mono text-2xl font-bold text-[#5cd6a0] tabular-nums">
                  {cash} TL
                </div>
              </div>
              <div className="rounded-2xl bg-[#13171f] border border-[#232a38] p-4">
                <div className="text-xs text-[#9aa4b2]">Müşteri Memnuniyeti</div>
                <div className="font-mono text-2xl font-bold text-[#f2f4f7] tabular-nums">
                  %{Math.round(reputation)}
                </div>
              </div>
              <div className="rounded-2xl bg-[#13171f] border border-[#232a38] p-4">
                <div className="text-xs text-[#9aa4b2]">Ekip</div>
                <div className="font-mono text-2xl font-bold text-[#ff9b75] tabular-nums">
                  {staffCount} kişi
                </div>
              </div>
              <div className="rounded-2xl bg-[#13171f] border border-[#232a38] p-4">
                <div className="text-xs text-[#9aa4b2]">Gün · Rekor</div>
                <div className="font-mono text-xl font-bold text-[#cbd5e1] tabular-nums">
                  {Math.floor(day)} · {bestCash} TL
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 rounded-xl bg-[#171c25] border border-[#262f3e] text-xs sm:text-sm text-[#cbd5e1]">
              {lastLog}
            </div>

            {/* Department Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {depts.map((d) => {
                const ratio = d.price / d.fairPrice;
                const priceStatus =
                  ratio > 1.2 ? 'Pahalı' : ratio < 0.9 ? 'Çok Uygun' : 'Dengeli';
                const pct = Math.round((d.stock / d.maxStock) * 100);
                return (
                  <div
                    key={d.id}
                    className="rounded-2xl bg-[#13171f] border border-[#232a38] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#f2f4f7]">{d.name}</h3>
                        <p className="text-xs text-[#9aa4b2] font-mono tabular-nums">
                          Alış {d.cost} TL · Satılan {d.soldTotal} · {priceStatus}
                        </p>
                      </div>
                      <ShoppingBasket className="w-5 h-5 text-[#ff7a47] shrink-0" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-mono tabular-nums">
                        <span className="text-[#9aa4b2]">Raf Doluluğu</span>
                        <span className={d.stock < 6 ? 'text-[#f87171]' : 'text-[#d8dee9]'}>
                          {d.stock}/{d.maxStock}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width] duration-200"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: pct < 25 ? '#ef4444' : pct < 55 ? '#f59e0b' : '#34d399',
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 bg-[#1a202b] rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => adjustPrice(d.id, -2)}
                          aria-label="Fiyat azalt"
                          className="w-8 h-8 rounded-lg hover:bg-[#273042] flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="font-mono text-sm font-bold px-2 tabular-nums">
                          {d.price} TL
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustPrice(d.id, 2)}
                          aria-label="Fiyat artır"
                          className="w-8 h-8 rounded-lg hover:bg-[#273042] flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => restockDept(d.id)}
                        className="min-h-[38px] px-4 rounded-xl bg-[#ff5c28] hover:bg-[#ff7347] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Package className="w-3.5 h-3.5" />
                        +10 Stok Al ({Math.min(10, d.maxStock - d.stock) * d.cost} TL)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Upgrades bar */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={hireStaff}
                className="min-h-[44px] px-4 rounded-xl bg-[#1a202c] hover:bg-[#242c3c] border border-[#2d3748] text-xs sm:text-sm font-medium flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#ff8b60]" />
                Kasiyer Al ({staffCount * 220} TL)
              </button>
              <button
                type="button"
                onClick={upgradeShelves}
                className="min-h-[44px] px-4 rounded-xl bg-[#1a202c] hover:bg-[#242c3c] border border-[#2d3748] text-xs sm:text-sm font-medium flex items-center gap-2 cursor-pointer"
              >
                <TrendingUp className="w-4 h-4 text-[#5cd6a0]" />
                Raf Kapasitesi +12 (300 TL)
              </button>
              <button
                type="button"
                disabled={autoRestock}
                onClick={enableAuto}
                className="min-h-[44px] px-4 rounded-xl bg-[#1a202c] hover:bg-[#242c3c] disabled:opacity-50 border border-[#2d3748] text-xs sm:text-sm font-medium flex items-center gap-2 cursor-pointer"
              >
                <Package className="w-4 h-4 text-[#60a5fa]" />
                {autoRestock ? 'Otomatik Tedarik Açık' : 'Otomatik Tedarik (480 TL)'}
              </button>
              <button
                type="button"
                onClick={start}
                className="ml-auto min-h-[44px] px-3 rounded-xl text-xs text-[#9aa4b2] hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Sıfırla
              </button>
            </div>
          </>
        )}
      </div>
    </GameShell>
  );
}
