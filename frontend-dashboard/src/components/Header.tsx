import { Radio, Plus, Activity } from 'lucide-react';

interface HeaderProps {
  connected: boolean;
  onSimulate: () => void;
}

export function Header({ connected, onSimulate }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 px-3 pt-3 md:px-6 md:pt-5">
      <div className="glass-panel mx-auto flex max-w-[1500px] items-center justify-between gap-3 rounded-full px-4 py-2.5 shadow-[0_12px_48px_rgba(0,0,0,0.22)] md:px-6 md:py-3">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-amber/20 blur-lg" />
            <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#30271f] text-champagne">
              <Radio className="h-4 w-4" />
            </div>
          </div>
          <div>
            <h1 className="font-display text-xl leading-none tracking-wide text-ivory md:text-2xl">
              Highway Vehicle Detection
            </h1>
            <p className="mt-1 hidden text-[9px] uppercase tracking-[0.16em] text-taupe sm:block">
              Vehicle intelligence
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          <div
            className={`flex items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-medium tracking-wide transition-all md:px-4 md:text-xs ${
              connected
                ? 'border-emerald-300/15 bg-emerald-300/[0.06] text-emerald-100/80'
                : 'border-white/10 bg-white/[0.03] text-taupe'
            }`}
          >
            <span className="relative flex h-2 w-2">
              {connected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-50" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-300' : 'bg-stone-500'
                }`}
              />
            </span>
            {connected ? 'Pipeline Active' : 'Connecting'}
            <span className="text-white/20">·</span>
            <span className="hidden sm:inline">{connected ? 'Realtime' : 'Standby'}</span>
          </div>

          <button
            onClick={onSimulate}
            disabled={!connected}
            className="group flex items-center gap-2 rounded-full bg-champagne px-3.5 py-2.5 text-[11px] font-semibold text-[#141210] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 md:px-5 md:text-xs"
          >
            <Activity className="h-3.5 w-3.5 transition-transform group-hover:scale-110" />
            <span className="hidden sm:inline">Simulate Detection</span>
            <Plus className="h-4 w-4 sm:hidden" />
          </button>
        </div>
      </div>
    </header>
  );
}
