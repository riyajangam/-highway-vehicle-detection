import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { Palette } from 'lucide-react';
import type { VehicleDetection, VehicleColor, VehicleStats } from '@/lib/api';
import { ALL_COLORS, COLOR_HEX } from '@/lib/api';

interface ColorChartProps {
  detections: VehicleDetection[];
  stats: VehicleStats | null;
}

export function ColorChart({ detections, stats }: ColorChartProps) {
  const data = useMemo(() => {
    const counts = new Map<VehicleColor, number>();
    for (const c of ALL_COLORS) counts.set(c, 0);
    if (stats?.colors) {
      for (const item of stats.colors) counts.set(item.color, item.count);
    } else {
      for (const d of detections) counts.set(d.color, (counts.get(d.color) ?? 0) + 1);
    }
    return ALL_COLORS.map((c) => ({ color: c, count: counts.get(c) ?? 0, hex: COLOR_HEX[c] }));
  }, [detections, stats]);

  const total = data.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="glass-panel flex h-full flex-col rounded-2xl p-4 md:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-sand" />
          <span className="text-sm font-semibold text-ivory">Color Breakdown</span>
        </div>
        <span className="text-xs text-taupe">{total} detections</span>
      </div>

      <div className="flex-1 min-h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(235, 224, 212, 0.08)" vertical={false} />
            <XAxis
              dataKey="color"
              tick={{ fill: '#9E9389', fontSize: 11 }}
              axisLine={{ stroke: 'rgba(235, 224, 212, 0.12)' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: '#9E9389', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(235, 224, 212, 0.06)' }}
              contentStyle={{
                background: 'rgba(28, 24, 21, 0.96)',
                border: '1px solid rgba(235, 224, 212, 0.16)',
                borderRadius: 12,
                fontSize: 12,
                color: '#F4EFEA',
              }}
              labelStyle={{ color: '#D6C7B6' }}
            />
            <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={64}>
              {data.map((entry) => (
                <Cell key={entry.color} fill={entry.hex} stroke={entry.color === 'Black' ? '#334155' : 'none'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {data.map((item) => (
          <div key={item.color} className="flex items-center gap-1.5 text-[11px] text-taupe">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/20"
              style={{ background: item.hex }}
            />
            <span className="truncate">{item.color}</span>
            <span className="ml-auto font-semibold tabular-nums text-sand">{item.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
