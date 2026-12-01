export type AppTab = 'satellite' | 'radar' | 'forecast' | 'history';

export interface PresetLocation {
  id: string;
  name: string;
  shortName: string;
  region: string;
  lat: number;
  lon: number;
  defaultZoom: number;
  isGps?: boolean;
}

export type SatelliteRegion = 'south-america' | 'europe';

export type SatelliteSourcePreference =
  | 'auto'
  | 'goes19-ssa'
  | 'goes16-ssa'
  | 'goes19-fd'
  | 'eumetsat-mtg'
  | 'eumetsat-msg';

export interface SatelliteFrame {
  url: string;
  timestampUtc: string;
  labelLocal: string;
  sourceLabel: string;
}

export interface SatelliteFeedResult {
  frames: SatelliteFrame[];
  activeSource: string;
  region: SatelliteRegion;
  isFullDisk: boolean;
  usedFallback: boolean;
  fallbackNotice?: string;
}

export interface RainViewerFrame {
  time: number;
  path: string;
}

export interface RainViewerData {
  host: string;
  past: RainViewerFrame[];
  generated: number;
}

export interface OpenMeteoCurrent {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  dew_point_2m: number;
  surface_pressure: number;
  cloud_cover: number;
  cloud_cover_low: number;
  cloud_cover_mid: number;
  cloud_cover_high: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  wind_speed_80m: number;
  wind_direction_80m: number;
  wind_speed_180m: number;
  wind_direction_180m: number;
  weather_code: number;
  precipitation: number;
}

export interface OpenMeteoHourly {
  time: string[];
  temperature_2m: number[];
  weather_code: number[];
  cloud_cover_low: number[];
  cloud_cover_mid: number[];
  cloud_cover_high: number[];
  surface_pressure: number[];
  dew_point_2m: number[];
  cape: number[];
  precipitation_probability: number[];
  precipitation: number[];
  wind_speed_10m: number[];
  wind_direction_10m: number[];
  wind_speed_80m: number[];
  wind_direction_80m: number[];
  wind_speed_180m: number[];
  wind_direction_180m: number[];
}

export interface OpenMeteoDaily {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  precipitation_probability_max: number[];
  wind_speed_10m_max: number[];
  wind_direction_10m_dominant: number[];
  surface_pressure_mean: number[];
  sunshine_duration?: number[];
  sunrise?: string[];
  sunset?: string[];
}

export interface OpenMeteoForecast {
  latitude: number;
  longitude: number;
  timezone: string;
  timezone_abbreviation: string;
  elevation: number;
  fetchedAt: number;
  current: OpenMeteoCurrent;
  hourly: OpenMeteoHourly;
  daily: OpenMeteoDaily;
}

export interface HistoricalYearRecord {
  year: number;
  date: string;
  tempMax: number;
  tempMin: number;
  precipitationMm: number;
}

export interface HistoricalClimateSummary {
  dateLabel: string;
  monthDayKey: string;
  yearsAnalyzed: number;
  avgMax: number;
  avgMin: number;
  recordHot: {temp: number; year: number};
  recordCold: {temp: number; year: number};
  rainyYearsCount: number;
  records: HistoricalYearRecord[];
  fetchedAt: number;
}

// Global Leaflet type loaded from CDN in index.html
export interface LeafletMapInstance {
  setView(center: [number, number], zoom: number, options?: {animate?: boolean}): void;
  getZoom(): number;
  stop(): void;
  invalidateSize(options?: boolean | {animate?: boolean; pan?: boolean; debounceMoveend?: boolean}): void;
  remove(): void;
}

export interface LeafletTileLayerInstance {
  addTo(map: LeafletMapInstance): LeafletTileLayerInstance;
  setUrl(url: string, noRedraw?: boolean): LeafletTileLayerInstance;
  setOpacity(opacity: number): LeafletTileLayerInstance;
  setZIndex(zIndex: number): LeafletTileLayerInstance;
  on(event: string, handler: () => void): LeafletTileLayerInstance;
  off(event?: string): LeafletTileLayerInstance;
  remove(): void;
}

export interface LeafletDivIconInstance {
  options?: Record<string, unknown>;
}

export interface LeafletMarkerInstance {
  addTo(map: LeafletMapInstance): LeafletMarkerInstance;
  setLatLng(latlng: [number, number]): void;
  bindPopup(content: string): LeafletMarkerInstance;
  bindTooltip(
    content: string,
    options?: {
      permanent?: boolean;
      direction?: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto';
      offset?: [number, number];
      className?: string;
    },
  ): LeafletMarkerInstance;
  setTooltipContent(content: string): LeafletMarkerInstance;
  bringToFront?(): LeafletMarkerInstance;
  remove(): void;
}

export interface LeafletGlobal {
  map(
    element: HTMLElement,
    options?: {
      center?: [number, number];
      zoom?: number;
      zoomControl?: boolean;
      attributionControl?: boolean;
      minZoom?: number;
      maxZoom?: number;
    },
  ): LeafletMapInstance;
  tileLayer(
    urlTemplate: string,
    options?: {
      attribution?: string;
      maxZoom?: number;
      maxNativeZoom?: number;
      subdomains?: string;
      opacity?: number;
      tileSize?: number;
      zIndex?: number;
      className?: string;
      errorTileUrl?: string;
    },
  ): LeafletTileLayerInstance;
  divIcon(options: {
    className?: string;
    html: string;
    iconSize?: [number, number];
    iconAnchor?: [number, number];
  }): LeafletDivIconInstance;
  marker(
    latlng: [number, number],
    options?: {
      icon?: LeafletDivIconInstance;
      zIndexOffset?: number;
    },
  ): LeafletMarkerInstance;
  circleMarker(
    latlng: [number, number],
    options?: {
      radius?: number;
      color?: string;
      weight?: number;
      fillColor?: string;
      fillOpacity?: number;
    },
  ): LeafletMarkerInstance;
}

declare global {
  interface Window {
    L?: LeafletGlobal;
  }
}
