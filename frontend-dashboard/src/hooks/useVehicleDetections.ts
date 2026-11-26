import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL, ALL_COLORS, type VehicleDetection, type VehicleDirection, type VehicleStats } from '@/lib/api';

export type FilterColor = VehicleDetection['color'] | 'All';
export type FilterDirection = VehicleDirection | 'All';

export function useVehicleDetections() {
  const [detections, setDetections] = useState<VehicleDetection[]>([]);
  const [stats, setStats] = useState<VehicleStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [detectionsResponse, statsResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/api/detections?limit=500`),
        fetch(`${API_BASE_URL}/api/stats`),
      ]);
      if (!detectionsResponse.ok) throw new Error(`API returned ${detectionsResponse.status}`);
      if (!statsResponse.ok) throw new Error(`Stats API returned ${statsResponse.status}`);
      const [data, liveStats] = await Promise.all([
        detectionsResponse.json() as Promise<VehicleDetection[]>,
        statsResponse.json() as Promise<VehicleStats>,
      ]);
      setDetections(data);
      setStats(liveStats);
      setConnected(true);
      setError(null);
    } catch (err) {
      setConnected(false);
      setError(err instanceof Error ? err.message : 'Unable to reach local API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();

    const eventSource = new EventSource(`${API_BASE_URL}/api/events`);
    eventSource.onopen = () => setConnected(true);
    eventSource.onerror = () => setConnected(false);
    eventSource.onmessage = (event) => {
      const row = JSON.parse(event.data) as VehicleDetection;
      setDetections((previous) =>
        previous.some((item) => item.id === row.id)
          ? previous
          : [row, ...previous].slice(0, 500)
      );
      void fetchAll();
    };

    const polling = window.setInterval(() => void fetchAll(), 5000);
    return () => {
      eventSource.close();
      window.clearInterval(polling);
    };
  }, [fetchAll]);

  const simulate = useCallback(async () => {
    const maxId = detections.reduce((maximum, item) => Math.max(maximum, item.vehicle_id), 1000);
    const directions: VehicleDirection[] = ['Inbound', 'Outbound'];
    const body = {
      vehicle_id: maxId + 1,
      color: ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)],
      direction: directions[Math.floor(Math.random() * directions.length)],
    };

    try {
      const response = await fetch(`${API_BASE_URL}/api/detections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error || `API returned ${response.status}`);
      }
      setError(null);
      await fetchAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    }
  }, [detections, fetchAll]);

  return { detections, stats, loading, connected, error, simulate, refresh: fetchAll };
}
