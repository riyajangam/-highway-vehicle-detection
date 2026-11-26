import { Header } from '@/components/Header';
import { KpiRow } from '@/components/KpiRow';
import { LiveStreamPlayer } from '@/components/LiveStreamPlayer';
import { ColorChart } from '@/components/ColorChart';
import { DetectionsTable } from '@/components/DetectionsTable';
import { useVehicleDetections } from '@/hooks/useVehicleDetections';

function App() {
  const { detections, stats, loading, connected, simulate } = useVehicleDetections();

  return (
    <div className="min-h-screen text-ivory">
      <div className="relative">
        <Header connected={connected} onSimulate={simulate} />

        <main className="max-w-[1600px] mx-auto px-4 md:px-8 pb-8 pt-8 md:pt-12 space-y-6">
          <section className="pb-2 md:pb-4">
            <p className="mb-3 text-[10px] uppercase tracking-[0.28em] text-amber">Vehicle intelligence / 01</p>
            <h2 className="max-w-4xl font-display text-4xl leading-[1.05] tracking-tight text-ivory sm:text-5xl md:text-6xl">
              Ascend beyond limits with intelligent vehicle telemetry
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-taupe md:text-base">
              A real-time vision pipeline bringing NVIDIA DeepStream detection and MediaMTX streaming into one clear view.
            </p>
          </section>

          <KpiRow detections={detections} stats={stats} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <LiveStreamPlayer />
            <ColorChart detections={detections} stats={stats} />
          </div>

          <DetectionsTable detections={detections} loading={loading} />
        </main>

        <footer className="mt-6 border-t border-white/[0.08]">
          <div className="max-w-[1600px] mx-auto px-4 md:px-8 py-4 text-center text-[11px] text-taupe font-mono">
            Local PostgreSQL Vehicle Analytics · Realtime Telemetry · {stats?.total ?? detections.length} detections logged
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
