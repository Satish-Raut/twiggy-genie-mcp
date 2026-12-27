export interface CityMeta {
  name: string;
  lat: number;
  lng: number;
  defaultAddress: string;
}

export const CITY_CENTROIDS: Record<string, CityMeta> = {
  Bengaluru: {
    name: 'Bengaluru',
    lat: 12.9716,
    lng: 77.5946,
    defaultAddress: '100 Feet Road, Indiranagar, Bengaluru 560038',
  },
  Mumbai: {
    name: 'Mumbai',
    lat: 19.076,
    lng: 72.8777,
    defaultAddress: 'Linking Road, Bandra West, Mumbai 400050',
  },
  Delhi: {
    name: 'Delhi',
    lat: 28.6139,
    lng: 77.209,
    defaultAddress: 'Block B, Connaught Place, New Delhi 110001',
  },
  Hyderabad: {
    name: 'Hyderabad',
    lat: 17.385,
    lng: 78.4867,
    defaultAddress: 'Road No. 36, Jubilee Hills, Hyderabad 500033',
  },
  Pune: {
    name: 'Pune',
    lat: 18.5204,
    lng: 73.8567,
    defaultAddress: 'Lane 7, Koregaon Park, Pune 411001',
  },
  Chennai: {
    name: 'Chennai',
    lat: 13.0827,
    lng: 80.2707,
    defaultAddress: 'Khader Nawaz Khan Road, Nungambakkam, Chennai 600006',
  },
};

export const SUPPORTED_CITIES = Object.keys(CITY_CENTROIDS);

export function normalizeCity(city?: string): string {
  if (!city) return 'Bengaluru';
  const trimmed = city.trim().toLowerCase();
  const map: Record<string, string> = {
    bangalore: 'Bengaluru',
    bengaluru: 'Bengaluru',
    blr: 'Bengaluru',
    mumbai: 'Mumbai',
    bombay: 'Mumbai',
    delhi: 'Delhi',
    'new delhi': 'Delhi',
    ncr: 'Delhi',
    hyderabad: 'Hyderabad',
    hyd: 'Hyderabad',
    pune: 'Pune',
    chennai: 'Chennai',
    madras: 'Chennai',
  };
  return map[trimmed] || SUPPORTED_CITIES.find((c) => c.toLowerCase() === trimmed) || 'Bengaluru';
}

export function getCityMeta(city?: string): CityMeta {
  return CITY_CENTROIDS[normalizeCity(city)] || CITY_CENTROIDS.Bengaluru;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calculateEtaMinutes(
  prepMinutes: number,
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number,
): { distance_km: number; travel_minutes: number; eta_minutes: number } {
  const dist = haversineKm(userLat, userLng, restLat, restLng);
  // City scooter speed ~20 km/h => ~3 min/km, capped cleanly for realistic city delivery
  const travelMinutes = Math.max(4, Math.min(28, Math.round(dist * 2.2)));
  return {
    distance_km: Number(dist.toFixed(1)),
    travel_minutes: travelMinutes,
    eta_minutes: Math.round(prepMinutes + travelMinutes),
  };
}
