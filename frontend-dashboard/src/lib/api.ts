export type VehicleColor = 'White' | 'Black' | 'Silver' | 'Red' | 'Blue' | 'Yellow' | 'Green' | 'Gray' | 'Brown' | 'unknown';
export type VehicleDirection = 'Inbound' | 'Outbound';

export interface VehicleDetection {
  id: number;
  vehicle_id: number;
  color: VehicleColor;
  direction: VehicleDirection;
  timestamp: string;
}

export interface VehicleStats {
  total: number;
  last_hour: number;
  colors: Array<{ color: VehicleColor; count: number }>;

  directions: Array<{ direction: VehicleDirection; count: number }>;

}

export const COLOR_HEX: Record<VehicleColor, string> = {
  White: '#f8fafc',
  Black: '#1e293b',
  Silver: '#cbd5e1',
  Red: '#ef4444',
  Blue: '#3b82f6',
  Yellow: '#facc15',
  Green: '#22c55e',
  Gray: '#94a3b8',
  Brown: '#a16207',
  unknown: '#64748b',
};

export const ALL_COLORS: VehicleColor[] = [
  'White', 'Black', 'Silver', 'Red', 'Blue', 'Yellow', 'Green', 'Gray', 'Brown', 'unknown'
];

export const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:3001';
