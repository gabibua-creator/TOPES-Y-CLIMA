import {SatelliteRegion} from '../types/weather';

// GOES-East (GOES-19 / GOES-16) ABI Geostationary Fixed Grid Projection
// Sub-satellite longitude: 75.2° W (-75.2)
const SAT_H = 42164160; // Geocentric satellite height (m)
const R_EQ = 6378137; // GRS80 semi-major axis (m)
const R_POL = 6356752.31414; // GRS80 semi-minor axis (m)
const E2 = 1 - (R_POL * R_POL) / (R_EQ * R_EQ);
const LON_0_RAD = (-75.2 * Math.PI) / 180;

// Empirically calibrated isotropic ABI bounds for NOAA/STAR South America Southern (SSA) sector (1800x1080 = 5:3)
const SSA_BOUNDS = {
  xMin: -0.052548,
  xMax: 0.14927,
  yTop: -0.036844,
  yBot: -0.157935,
};

// Full Disk (FD) bounds (1:1 aspect ratio)
const FD_BOUNDS = {
  xMin: -0.151872,
  xMax: 0.151872,
  yTop: 0.151872,
  yBot: -0.151872,
};

// EUMETSAT Meteosat European Sector WMS EPSG:4326 bounds (1200x720 = 5:3 aspect ratio)
export const EUROPE_WMS_BBOX = {
  lonMin: -25,
  latMin: 33,
  lonMax: 45,
  latMax: 72,
};

export function isInEuropeBounds(latDeg: number, lonDeg: number): boolean {
  return latDeg >= 35 && latDeg <= 72 && lonDeg >= -25 && lonDeg <= 45;
}

export function detectSatelliteRegion(latDeg: number, lonDeg: number): SatelliteRegion {
  return isInEuropeBounds(latDeg, lonDeg) ? 'europe' : 'south-america';
}

export interface SatellitePointProjection {
  visible: boolean;
  inFrame: boolean;
  xn: number; // 0..1 left-to-right
  yn: number; // 0..1 top-to-bottom
}

export function projectLatLonToGoesEast(
  latDeg: number,
  lonDeg: number,
  isFullDisk = false,
): SatellitePointProjection {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;

  const phiC = Math.atan((R_POL / R_EQ) ** 2 * Math.tan(lat));
  const rC = R_POL / Math.sqrt(1 - E2 * Math.cos(phiC) ** 2);

  const sx = SAT_H - rC * Math.cos(phiC) * Math.cos(lon - LON_0_RAD);
  const sy = -rC * Math.cos(phiC) * Math.sin(lon - LON_0_RAD);
  const sz = rC * Math.sin(phiC);

  // Earth horizon visibility check from geostationary orbit
  const inequality = SAT_H * (SAT_H - sx);
  const threshold = sy * sy + (R_EQ / R_POL) ** 2 * sz * sz;
  if (inequality < threshold) {
    return {visible: false, inFrame: false, xn: 0.5, yn: 0.5};
  }

  const xRad = Math.asin(-sy / Math.sqrt(sx * sx + sy * sy + sz * sz));
  const yRad = Math.atan(sz / sx);

  const bounds = isFullDisk ? FD_BOUNDS : SSA_BOUNDS;
  const xn = (xRad - bounds.xMin) / (bounds.xMax - bounds.xMin);
  const yn = (bounds.yTop - yRad) / (bounds.yTop - bounds.yBot);

  // Account for NOAA bottom caption bar (~3.5% of image height)
  const inFrame = xn >= 0.02 && xn <= 0.98 && yn >= 0.02 && yn <= 0.94;

  return {
    visible: true,
    inFrame,
    xn: Math.max(0, Math.min(1, xn)),
    yn: Math.max(0, Math.min(1, yn)),
  };
}

export function projectLatLonToEuropeWms(
  latDeg: number,
  lonDeg: number,
): SatellitePointProjection {
  const xn =
    (lonDeg - EUROPE_WMS_BBOX.lonMin) /
    (EUROPE_WMS_BBOX.lonMax - EUROPE_WMS_BBOX.lonMin);
  const yn =
    (EUROPE_WMS_BBOX.latMax - latDeg) /
    (EUROPE_WMS_BBOX.latMax - EUROPE_WMS_BBOX.latMin);

  const inFrame = xn >= 0.01 && xn <= 0.99 && yn >= 0.01 && yn <= 0.99;

  return {
    visible: true,
    inFrame,
    xn: Math.max(0, Math.min(1, xn)),
    yn: Math.max(0, Math.min(1, yn)),
  };
}

export function projectLatLonToSatellite(
  latDeg: number,
  lonDeg: number,
  region: SatelliteRegion,
  isFullDisk: boolean,
): SatellitePointProjection {
  if (region === 'europe' && !isFullDisk) {
    return projectLatLonToEuropeWms(latDeg, lonDeg);
  }
  return projectLatLonToGoesEast(latDeg, lonDeg, isFullDisk);
}
