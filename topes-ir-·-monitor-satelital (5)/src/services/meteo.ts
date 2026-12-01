import {
  HistoricalClimateSummary,
  HistoricalYearRecord,
  OpenMeteoForecast,
  PresetLocation,
  RainViewerData,
} from '../types/weather';

const FORECAST_CACHE_PREFIX = 'topes_ir_forecast_v3_';
const HISTORY_CACHE_PREFIX = 'topes_ir_history50_v1_';

export async function fetchRainViewerRadar(): Promise<RainViewerData> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`Error del servidor de radar (HTTP ${res.status}).`);
    }
    const data = await res.json();
    if (!data?.host || !Array.isArray(data?.radar?.past)) {
      throw new Error('RainViewer no devolvió datos válidos de radar.');
    }
    return {
      host: data.host,
      past: data.radar.past,
      generated: data.generated ?? Math.floor(Date.now() / 1000),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al consultar el radar de RainViewer.');
    }
    throw new Error(
      err instanceof Error ? err.message : 'No se pudo conectar con la API de radar RainViewer.',
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

function locationCacheKey(location: PresetLocation): string {
  if (location.id === 'gps-current') {
    return `gps_${location.lat.toFixed(2)}_${location.lon.toFixed(2)}`;
  }
  return location.id;
}

export function getCachedForecast(location: PresetLocation): OpenMeteoForecast | null {
  try {
    const raw = localStorage.getItem(`${FORECAST_CACHE_PREFIX}${locationCacheKey(location)}`);
    if (!raw) return null;
    return JSON.parse(raw) as OpenMeteoForecast;
  } catch {
    return null;
  }
}

export async function fetchOpenMeteoForecast(
  location: PresetLocation,
): Promise<{data: OpenMeteoForecast; fromCache: boolean; warning?: string}> {
  const params = new URLSearchParams({
    latitude: String(location.lat),
    longitude: String(location.lon),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'dew_point_2m',
      'surface_pressure',
      'cloud_cover',
      'cloud_cover_low',
      'cloud_cover_mid',
      'cloud_cover_high',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_speed_80m',
      'wind_direction_80m',
      'wind_speed_180m',
      'wind_direction_180m',
      'weather_code',
      'precipitation',
    ].join(','),
    hourly: [
      'temperature_2m',
      'weather_code',
      'cloud_cover_low',
      'cloud_cover_mid',
      'cloud_cover_high',
      'surface_pressure',
      'dew_point_2m',
      'cape',
      'precipitation_probability',
      'precipitation',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_speed_80m',
      'wind_direction_80m',
      'wind_speed_180m',
      'wind_direction_180m',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_direction_10m_dominant',
      'surface_pressure_mean',
      'sunshine_duration',
      'sunrise',
      'sunset',
    ].join(','),
    timezone: 'auto',
    past_days: '10',
    forecast_days: '10',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url, {signal: controller.signal, cache: 'no-store'});
    if (!res.ok) {
      throw new Error(`Open-Meteo respondió con error HTTP ${res.status}.`);
    }
    const json = await res.json();
    const forecast: OpenMeteoForecast = {
      latitude: json.latitude,
      longitude: json.longitude,
      timezone: json.timezone,
      timezone_abbreviation: json.timezone_abbreviation,
      elevation: json.elevation,
      fetchedAt: Date.now(),
      current: json.current,
      hourly: json.hourly,
      daily: json.daily,
    };

    try {
      localStorage.setItem(
        `${FORECAST_CACHE_PREFIX}${locationCacheKey(location)}`,
        JSON.stringify(forecast),
      );
    } catch {
      // Ignore storage quota errors
    }

    return {data: forecast, fromCache: false};
  } catch (err) {
    const cached = getCachedForecast(location);
    if (cached) {
      return {
        data: cached,
        fromCache: true,
        warning:
          'No se pudo actualizar el pronóstico desde Open-Meteo. Mostrando datos guardados en caché local.',
      };
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al consultar Open-Meteo.');
    }
    throw new Error(
      err instanceof Error
        ? `Error de conexión con Open-Meteo: ${err.message}`
        : 'No se pudo obtener el pronóstico de Open-Meteo.',
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export function getCachedHistoricalClimate(
  location: PresetLocation,
  monthDayKey: string,
): HistoricalClimateSummary | null {
  try {
    const key = `${HISTORY_CACHE_PREFIX}${locationCacheKey(location)}_${monthDayKey}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as HistoricalClimateSummary;
  } catch {
    return null;
  }
}

export async function fetchHistoricalClimate50Years(
  location: PresetLocation,
): Promise<{data: HistoricalClimateSummary; fromCache: boolean; warning?: string}> {
  const now = new Date();
  const currentYear = now.getFullYear();
  const month = now.getMonth() + 1;
  const rawDay = now.getDate();
  // Handle Feb 29 cleanly across non-leap years
  const day = month === 2 && rawDay === 29 ? 28 : rawDay;

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const monthDayKey = `${mm}-${dd}`;
  const dateLabel = now.toLocaleDateString('es-AR', {day: 'numeric', month: 'long'});

  const cached = getCachedHistoricalClimate(location, monthDayKey);
  // Reuse same-day historical cache if fetched within last 12 hours
  if (cached && Date.now() - cached.fetchedAt < 12 * 60 * 60 * 1000) {
    return {data: cached, fromCache: true};
  }

  const startYear = currentYear - 50;
  const endYear = currentYear - 1;
  const startDate = `${startYear}-${mm}-${dd}`;
  const endDate = `${endYear}-${mm}-${dd}`;

  const params = new URLSearchParams({
    latitude: String(location.lat),
    longitude: String(location.lon),
    start_date: startDate,
    end_date: endDate,
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
    timezone: 'auto',
  });

  const url = `https://archive-api.open-meteo.com/v1/archive?${params.toString()}`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) {
      throw new Error(`Open-Meteo Archive respondió con error HTTP ${res.status}.`);
    }
    const json = await res.json();
    const times: string[] = json?.daily?.time ?? [];
    const maxArr: Array<number | null> = json?.daily?.temperature_2m_max ?? [];
    const minArr: Array<number | null> = json?.daily?.temperature_2m_min ?? [];
    const precipArr: Array<number | null> = json?.daily?.precipitation_sum ?? [];

    const records: HistoricalYearRecord[] = [];
    for (let i = 0; i < times.length; i++) {
      const dateStr = times[i];
      if (!dateStr || dateStr.slice(5) !== monthDayKey) continue;
      const tMax = maxArr[i];
      const tMin = minArr[i];
      const precip = precipArr[i];
      if (typeof tMax !== 'number' || typeof tMin !== 'number') continue;

      records.push({
        year: Number(dateStr.slice(0, 4)),
        date: dateStr,
        tempMax: tMax,
        tempMin: tMin,
        precipitationMm: typeof precip === 'number' ? precip : 0,
      });
    }

    if (records.length === 0) {
      throw new Error('No se encontraron registros históricos para esta fecha.');
    }

    // Sort from most recent year backwards
    records.sort((a, b) => b.year - a.year);

    const avgMax = records.reduce((sum, r) => sum + r.tempMax, 0) / records.length;
    const avgMin = records.reduce((sum, r) => sum + r.tempMin, 0) / records.length;

    let recordHot = {temp: records[0].tempMax, year: records[0].year};
    let recordCold = {temp: records[0].tempMin, year: records[0].year};
    let rainyYearsCount = 0;

    for (const r of records) {
      if (r.tempMax > recordHot.temp) {
        recordHot = {temp: r.tempMax, year: r.year};
      }
      if (r.tempMin < recordCold.temp) {
        recordCold = {temp: r.tempMin, year: r.year};
      }
      if (r.precipitationMm >= 0.2) {
        rainyYearsCount += 1;
      }
    }

    const summary: HistoricalClimateSummary = {
      dateLabel,
      monthDayKey,
      yearsAnalyzed: records.length,
      avgMax,
      avgMin,
      recordHot,
      recordCold,
      rainyYearsCount,
      records,
      fetchedAt: Date.now(),
    };

    try {
      const key = `${HISTORY_CACHE_PREFIX}${locationCacheKey(location)}_${monthDayKey}`;
      localStorage.setItem(key, JSON.stringify(summary));
    } catch {
      // Ignore storage quota errors
    }

    return {data: summary, fromCache: false};
  } catch (err) {
    if (cached) {
      return {
        data: cached,
        fromCache: true,
        warning:
          'No se pudo conectar con Open-Meteo Archive. Mostrando histórico guardado en caché local.',
      };
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al consultar el archivo histórico de Open-Meteo.');
    }
    throw new Error(
      err instanceof Error
        ? err.message
        : 'No se pudo obtener el comparativo climático histórico.',
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export const fetchHistoricalClimate20Years = fetchHistoricalClimate50Years;
