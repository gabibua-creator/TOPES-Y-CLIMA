import {PresetLocation} from '../types/weather';

export const MAX_FAVORITE_LOCATIONS = 4;

export const PRESET_LOCATIONS: PresetLocation[] = [
  {
    id: 'villa-luzuriaga',
    name: 'Villa Luzuriaga / AMBA',
    shortName: 'Villa Luzuriaga',
    region: 'La Matanza · Buenos Aires',
    lat: -34.6731,
    lon: -58.594,
    defaultZoom: 12,
  },
  {
    id: 'argentina-central',
    name: 'Argentina Central',
    shortName: 'Arg. Central',
    region: 'Región Pampeana',
    lat: -33.5,
    lon: -61.5,
    defaultZoom: 6,
  },
  {
    id: 'cordoba',
    name: 'Córdoba',
    shortName: 'Córdoba',
    region: 'Córdoba · Argentina',
    lat: -31.42,
    lon: -64.18,
    defaultZoom: 8,
  },
  {
    id: 'barcelona',
    name: 'Barcelona',
    shortName: 'Barcelona',
    region: 'Cataluña · España',
    lat: 41.39,
    lon: 2.17,
    defaultZoom: 9,
  },
];

const STORAGE_LOCATION_KEY = 'topes_ir_last_location_v1';
const STORAGE_GPS_LOCATION_KEY = 'topes_ir_gps_location_v1';
const STORAGE_FAVORITES_KEY = 'topes_ir_favorites_v1';
const STORAGE_ACTIVE_CUSTOM_KEY = 'topes_ir_active_custom_v1';

function normalizePresetLocation(loc: PresetLocation): PresetLocation {
  if (
    loc.id === 'villa-luzuriaga' &&
    Math.abs(loc.lat - -34.66) < 0.008 &&
    Math.abs(loc.lon - -58.58) < 0.008
  ) {
    return {
      ...loc,
      region: 'La Matanza · Buenos Aires',
      lat: -34.6731,
      lon: -58.594,
      defaultZoom: Math.max(loc.defaultZoom ?? 12, 12),
    };
  }
  return loc;
}

export function getSavedFavorites(): PresetLocation[] {
  try {
    const raw = localStorage.getItem(STORAGE_FAVORITES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PresetLocation[];
      if (Array.isArray(parsed)) {
        const valid = parsed
          .filter(
            (item) =>
              item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              typeof item.shortName === 'string' &&
              typeof item.lat === 'number' &&
              typeof item.lon === 'number',
          )
          .slice(0, MAX_FAVORITE_LOCATIONS)
          .map(normalizePresetLocation);
        return valid;
      }
    }
  } catch {
    // Ignorar error de localStorage
  }
  return PRESET_LOCATIONS.slice(0, MAX_FAVORITE_LOCATIONS);
}

export function saveFavorites(favorites: PresetLocation[]): void {
  try {
    localStorage.setItem(
      STORAGE_FAVORITES_KEY,
      JSON.stringify(favorites.slice(0, MAX_FAVORITE_LOCATIONS)),
    );
  } catch {
    // Ignorar error de localStorage
  }
}

export function getSavedGpsLocation(): PresetLocation | null {
  try {
    const raw = localStorage.getItem(STORAGE_GPS_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PresetLocation;
    if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
      return parsed;
    }
  } catch {
    // Ignorar error de localStorage
  }
  return null;
}

export function saveGpsLocation(loc: PresetLocation): void {
  try {
    localStorage.setItem(STORAGE_GPS_LOCATION_KEY, JSON.stringify(loc));
  } catch {
    // Ignorar error de localStorage
  }
}

export function getSavedCustomLocation(): PresetLocation | null {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_CUSTOM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PresetLocation;
    if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
      return normalizePresetLocation(parsed);
    }
  } catch {
    // Ignorar error de localStorage
  }
  return null;
}

export function saveCustomLocation(loc: PresetLocation): void {
  try {
    localStorage.setItem(STORAGE_ACTIVE_CUSTOM_KEY, JSON.stringify(loc));
  } catch {
    // Ignorar error de localStorage
  }
}

export function getSavedLocationId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_LOCATION_KEY);
    if (saved === 'gps-current' && getSavedGpsLocation()) {
      return saved;
    }
    if (saved) {
      const favorites = getSavedFavorites();
      if (favorites.some((loc) => loc.id === saved)) {
        return saved;
      }
      const custom = getSavedCustomLocation();
      if (custom && custom.id === saved) {
        return saved;
      }
    }
  } catch {
    // Ignorar error de acceso a localStorage
  }
  const favorites = getSavedFavorites();
  return favorites[0]?.id ?? PRESET_LOCATIONS[0].id;
}

export function saveLocationId(locationId: string): void {
  try {
    localStorage.setItem(STORAGE_LOCATION_KEY, locationId);
  } catch {
    // Ignorar error de escritura en localStorage
  }
}

export function getLocationById(id: string): PresetLocation {
  if (id === 'gps-current') {
    const gps = getSavedGpsLocation();
    if (gps) return gps;
  }
  const favorites = getSavedFavorites();
  const favMatch = favorites.find((l) => l.id === id);
  if (favMatch) return favMatch;

  const custom = getSavedCustomLocation();
  if (custom && custom.id === id) return custom;

  return favorites[0] ?? PRESET_LOCATIONS[0];
}

export function degreesToCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
  const normalized = ((deg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 22.5) % 16];
}

export interface WmoDescription {
  label: string;
  category: 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow';
}

export function describeWmoCode(code: number): WmoDescription {
  if (code === 0) return {label: 'Despejado', category: 'clear'};
  if (code === 1) return {label: 'Mayormente despejado', category: 'clear'};
  if (code === 2) return {label: 'Parcialmente nublado', category: 'partly'};
  if (code === 3) return {label: 'Cubierto', category: 'cloudy'};
  if (code === 45 || code === 48) return {label: 'Niebla o neblina', category: 'fog'};
  if (code >= 51 && code <= 57) return {label: 'Llovizna', category: 'rain'};
  if (code >= 61 && code <= 67) return {label: 'Lluvia', category: 'rain'};
  if (code >= 71 && code <= 77) return {label: 'Nieve / Granizo fino', category: 'snow'};
  if (code >= 80 && code <= 82) return {label: 'Chaparrones', category: 'rain'};
  if (code >= 85 && code <= 86) return {label: 'Chaparrones de nieve', category: 'snow'};
  if (code === 95) return {label: 'Tormenta eléctrica', category: 'storm'};
  if (code >= 96 && code <= 99) return {label: 'Tormenta fuerte con granizo', category: 'storm'};
  return {label: 'Variable', category: 'partly'};
}

export function classifyCape(cape: number): {label: string; toneClass: string} {
  if (cape < 300) return {label: 'Estable / Débil', toneClass: 'text-slate-300'};
  if (cape < 1000) return {label: 'Inestabilidad moderada', toneClass: 'text-cyan-400'};
  if (cape < 2500) return {label: 'Convección fuerte', toneClass: 'text-amber-400'};
  return {label: 'Inestabilidad extrema', toneClass: 'text-rose-400'};
}

export interface IrTopLevel {
  rangeTemp: string;
  altitudeKm: string;
  cloudType: string;
  description: string;
  swatchStyle: string;
}

export const IR_BAND13_SCALE: IrTopLevel[] = [
  {
    rangeTemp: '+25 a +5 °C',
    altitudeKm: '0 – 3 km',
    cloudType: 'Superficie / Nubes bajas',
    description: 'Estratos costeros, cúmulos húmedos o radiación térmica de tierra y mar.',
    swatchStyle: 'linear-gradient(90deg, #1E293B 0%, #475569 100%)',
  },
  {
    rangeTemp: '0 a −25 °C',
    altitudeKm: '3 – 7 km',
    cloudType: 'Nubes medias',
    description: 'Altocúmulos y altoestratos en capas frontales o nubosidad pre-frontal.',
    swatchStyle: 'linear-gradient(90deg, #64748B 0%, #CBD5E1 100%)',
  },
  {
    rangeTemp: '−30 a −50 °C',
    altitudeKm: '7 – 10 km',
    cloudType: 'Cúmulos desarrollados / Cirros',
    description: 'Cúmulos congestus en ascenso vertical o cirros densos de altura.',
    swatchStyle: 'linear-gradient(90deg, #0EA5E9 0%, #2563EB 100%)',
  },
  {
    rangeTemp: '−52 a −65 °C',
    altitudeKm: '10 – 13 km',
    cloudType: 'Tormentas convectivas',
    description: 'Cumulonimbos maduros con corrientes ascendentes activas y lluvia intensa.',
    swatchStyle: 'linear-gradient(90deg, #10B981 0%, #EAB308 100%)',
  },
  {
    rangeTemp: '−65 a −75 °C',
    altitudeKm: '13 – 15 km',
    cloudType: 'Topes convectivos muy fríos',
    description: 'Núcleos severos cerca de la tropopausa; potencial de ráfagas y granizo.',
    swatchStyle: 'linear-gradient(90deg, #F97316 0%, #DC2626 100%)',
  },
  {
    rangeTemp: '< −75 a −85 °C',
    altitudeKm: '> 15 km',
    cloudType: 'Overshooting tops',
    description: 'Penetración sobre la tropopausa; máxima intensidad convectiva y severidad.',
    swatchStyle: 'linear-gradient(90deg, #D946EF 0%, #F8FAFC 100%)',
  },
];
