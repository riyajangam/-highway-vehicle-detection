import { useEffect, useRef, useState } from 'react';
import { Car, ArrowDownToLine, Palette, Clock, TrendingUp } from 'lucide-react';
import type { VehicleDetection, VehicleStats } from '@/lib/api';

interface KpiRowProps { detections: VehicleDetection[]; stats: VehicleStats | null; }

function useAnimatedNumber(value: number, duration = 700) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);
  useEffect(() => {
    const prev = prevRef.current;
    if (prev === value) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(prev + (value - prev) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else prevRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return display;
}

function KpiCard({ label, children, icon, accent }: { label: string; children: React.ReactNode; icon: React.ReactNode; accent: string }) {
  return (
    <div className="glass-panel group relative overflow-hidden rounded-2xl p-4 transition-colors hover:border-white/20 md:p-5">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-10 blur-2xl" style={{ background: accent }} />
      <div className="mb-3 flex items-start justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-taupe">{label}</span>
        <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03]" style={{ color: accent }}>{icon}</div>
      </div>
      <div className="text-2xl font-semibold tracking-tight text-ivory tabular-nums md:text-3xl">{children}</div>
    </div>
  );
}

export function KpiRow({ stats }: KpiRowProps) {
  const total = stats?.total ?? 0;
  const animatedTotal = useAnimatedNumber(total);
  const inbound = stats?.directions.find((item) => item.direction === 'Inbound')?.count ?? 0;
  const outbound = stats?.directions.find((item) => item.direction === 'Outbound')?.count ?? 0;
  const inboundPct = total ? Math.round((inbound / total) * 100) : 0;
  const outboundPct = 100 - inboundPct;
  const top = stats?.colors.reduce((winner, item) => item.count > winner.count ? item : winner, { color: '—' as string, count: 0 });
  const topColor = top?.color ?? '—';
  const topCount = top?.count ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <KpiCard label="Total Vehicles" accent="#D6C7B6" icon={<Car className="h-4 w-4" />}><span className="tabular-nums">{animatedTotal}</span><div className="mt-2 flex items-center gap-1 text-xs text-sand/80"><TrendingUp className="h-3 w-3" /> tracked</div></KpiCard>
      <KpiCard label="Inbound / Outbound" accent="#C88A55" icon={<ArrowDownToLine className="h-4 w-4" />}><div className="flex items-baseline gap-2"><span className="text-sand tabular-nums">{inbound}</span><span className="text-white/30 text-lg">/</span><span className="text-amber tabular-nums">{outbound}</span></div><div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]"><div className="h-full bg-sand" style={{ width: `${inboundPct}%` }} /><div className="h-full bg-amber" style={{ width: `${outboundPct}%` }} /></div><div className="mt-1.5 flex justify-between text-[10px] text-taupe"><span>{inboundPct}% inbound</span><span>{outboundPct}% outbound</span></div></KpiCard>
      <KpiCard label="Most Common Color" accent="#D6C7B6" icon={<Palette className="h-4 w-4" />}><div className="flex items-center gap-2.5"><span className="h-4 w-4 rounded-full border border-white/20 bg-stone-500" /><span>{topColor}</span></div><div className="mt-2 text-xs text-taupe">{topCount} detections</div></KpiCard>
      <KpiCard label="Detections (Last Hour)" accent="#C88A55" icon={<Clock className="h-4 w-4" />}><span className="tabular-nums">{stats?.last_hour ?? 0}</span><div className="mt-2 flex items-center gap-1 text-xs text-amber"><Clock className="h-3 w-3" /> rolling 60 min</div></KpiCard>
    </div>
  );
}
