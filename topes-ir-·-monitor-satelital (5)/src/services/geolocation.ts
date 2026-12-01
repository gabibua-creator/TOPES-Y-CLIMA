import {PresetLocation} from '../types/weather';

async function reverseGeocodeNominatim(
  lat: number,
  lon: number,
): Promise<{shortName: string; name: string; region: string} | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14&accept-language=es`;
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address ?? {};
    const locality =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.hamlet ||
      addr.suburb ||
      addr.city_district ||
      addr.county ||
      data?.name;
    const state = addr.state || addr.province || addr.region || '';
    const country = addr.country || '';

    if (!locality) return null;
    const regionParts = [state, country].filter(Boolean).join(' · ');
    return {
      shortName: locality,
      name: state && state !== locality ? `${locality}, ${state}` : locality,
      region: regionParts || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function reverseGeocodeBigDataCloud(
  lat: number,
  lon: number,
): Promise<{shortName: string; name: string; region: string} | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=es`;
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) return null;
    const data = await res.json();
    const locality = data?.city || data?.locality || data?.principalSubdivision;
    const state = data?.principalSubdivision || '';
    const country = data?.countryName || '';
    if (!locality) return null;
    const regionParts = [state, country].filter(Boolean).join(' · ');
    return {
      shortName: locality,
      name: state && state !== locality ? `${locality}, ${state}` : locality,
      region: regionParts || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function getCurrentPositionPromise(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export async function detectGpsLocation(forceFresh = false): Promise<PresetLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Tu navegador no soporta geolocalización GPS.');
  }

  let position: GeolocationPosition;
  try {
    position = await getCurrentPositionPromise({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: forceFresh ? 0 : 60000,
    });
  } catch (err) {
    const geoErr = err as GeolocationPositionError;
    if (geoErr?.code === 1) {
      throw new Error('Permiso de ubicación GPS denegado.');
    }
    try {
      position = await getCurrentPositionPromise({
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: forceFresh ? 0 : 120000,
      });
    } catch (fallbackErr) {
      const fb = fallbackErr as GeolocationPositionError;
      if (fb?.code === 1) {
        throw new Error('Permiso de ubicación GPS denegado.');
      }
      if (fb?.code === 3) {
        throw new Error('Tiempo de espera agotado al obtener coordenadas GPS.');
      }
      throw new Error('No se pudo determinar tu ubicación GPS.');
    }
  }

  const lat = Number(position.coords.latitude.toFixed(4));
  const lon = Number(position.coords.longitude.toFixed(4));

  const place =
    (await reverseGeocodeNominatim(lat, lon)) ??
    (await reverseGeocodeBigDataCloud(lat, lon));

  const coordsText = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;

  return {
    id: 'gps-current',
    name: place?.name ?? `Ubicación GPS (${coordsText})`,
    shortName: place?.shortName ?? `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    region: place?.region ? `${place.region} · ${coordsText}` : coordsText,
    lat,
    lon,
    defaultZoom: 11,
    isGps: true,
  };
}

interface OpenMeteoGeocodingHit {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
}

export async function searchCitiesOpenMeteo(
  query: string,
  signal?: AbortSignal,
): Promise<PresetLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    name: trimmed,
    count: '6',
    language: 'es',
    format: 'json',
  });

  const url = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  const res = await fetch(url, {signal});
  if (!res.ok) {
    throw new Error('No se pudo consultar el buscador de ciudades.');
  }

  const data = (await res.json()) as {results?: OpenMeteoGeocodingHit[]};
  const results = data.results ?? [];

  return results.map((hit) => {
    const regionParts = [hit.admin1, hit.country].filter(Boolean).join(' · ');
    const fullName = hit.admin1 ? `${hit.name}, ${hit.admin1}` : hit.name;
    return {
      id: `city-${hit.id}`,
      name: fullName,
      shortName: hit.name,
      region: regionParts || `${hit.latitude.toFixed(2)}, ${hit.longitude.toFixed(2)}`,
      lat: Number(hit.latitude.toFixed(4)),
      lon: Number(hit.longitude.toFixed(4)),
      defaultZoom: 10,
    };
  });
}
