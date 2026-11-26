import { useMemo, useState } from 'react';
import { Search, ArrowDownToLine, ArrowUpFromLine, Filter, Car } from 'lucide-react';
import type { VehicleDetection, VehicleColor, VehicleDirection } from '@/lib/api';
import { ALL_COLORS, COLOR_HEX } from '@/lib/api';
import { formatTimestamp, timeAgo } from '@/lib/format';

interface DetectionsTableProps {
  detections: VehicleDetection[];
  loading: boolean;
}

type ColorFilter = VehicleColor | 'All';
type DirFilter = VehicleDirection | 'All';

export function DetectionsTable({ detections, loading }: DetectionsTableProps) {
  const [query, setQuery] = useState('');
  const [colorFilter, setColorFilter] = useState<ColorFilter>('All');
  const [dirFilter, setDirFilter] = useState<DirFilter>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return detections.filter((d) => {
      if (colorFilter !== 'All' && d.color !== colorFilter) return false;
      if (dirFilter !== 'All' && d.direction !== dirFilter) return false;
      if (q) {
        return (
          String(d.vehicle_id).includes(q) ||
          d.color.toLowerCase().includes(q) ||
          d.direction.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [detections, query, colorFilter, dirFilter]);

  return (
    <div className="glass-panel overflow-hidden rounded-2xl">
      <div className="flex flex-col justify-between gap-3 border-b border-white/[0.08] px-4 py-3 md:flex-row md:items-center">
        <div className="flex items-center gap-2">
          <Car className="h-4 w-4 text-sand" />
          <span className="text-sm font-semibold text-ivory">Recent Detections</span>
          <span className="ml-1 text-xs text-taupe">({filtered.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-white/[0.1] bg-black/20 px-3 py-1.5 transition-colors focus-within:border-sand/40">
            <Search className="h-3.5 w-3.5 text-taupe" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, color…"
              className="w-32 bg-transparent text-xs text-ivory outline-none placeholder:text-taupe/70 sm:w-40"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-taupe" />
            <select
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value as ColorFilter)}
              className="cursor-pointer rounded-full border border-white/[0.1] bg-[#211c18] px-3 py-1.5 text-xs text-ivory outline-none focus:border-sand/40"
            >
              <option value="All">All colors</option>
              {ALL_COLORS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value as DirFilter)}
              className="cursor-pointer rounded-full border border-white/[0.1] bg-[#211c18] px-3 py-1.5 text-xs text-ivory outline-none focus:border-sand/40"
            >
              <option value="All">All directions</option>
              <option value="Inbound">Inbound</option>
              <option value="Outbound">Outbound</option>
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-[#1c1815]">
            <tr className="text-left text-[10px] uppercase tracking-[0.16em] text-taupe">
              <th className="px-4 py-2.5 font-semibold">Vehicle ID</th>
              <th className="px-4 py-2.5 font-semibold">Color</th>
              <th className="px-4 py-2.5 font-semibold">Direction</th>
              <th className="px-4 py-2.5 font-semibold">Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-taupe text-xs">
                  Loading detections…
                </td>
              </tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-taupe text-xs">
                  No detections match your filters.
                </td>
              </tr>
            )}
            {!loading &&
              filtered.map((d) => {
                const isIn = d.direction === 'Inbound';
                return (
                  <tr
                    key={d.id}
                    className="border-t border-white/[0.06] transition-colors hover:bg-white/[0.025]"
                  >
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs text-sand">#{d.vehicle_id}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                        style={{
                          background: `${COLOR_HEX[d.color]}1a`,
                          borderColor: `${COLOR_HEX[d.color]}55`,
                          color: d.color === 'White' ? '#e2e8f0' : COLOR_HEX[d.color] === '#1e293b' ? '#94a3b8' : COLOR_HEX[d.color],
                        }}
                      >
                        <span
                          className="h-2 w-2 rounded-full border border-white/20"
                          style={{ background: d.color === 'Black' ? '#12100E' : COLOR_HEX[d.color] }}
                        />
                        {d.color}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          isIn ? 'text-sand' : 'text-amber'
                        }`}
                      >
                        {isIn ? <ArrowDownToLine className="h-3.5 w-3.5" /> : <ArrowUpFromLine className="h-3.5 w-3.5" />}
                        {d.direction}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-xs text-ivory/80">{formatTimestamp(d.timestamp)}</div>
                      <div className="text-[10px] text-taupe">{timeAgo(d.timestamp)}</div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
