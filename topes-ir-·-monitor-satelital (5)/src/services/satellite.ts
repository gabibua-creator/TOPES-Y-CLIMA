import {EUROPE_WMS_BBOX} from '../constants/satelliteGeo';
import {
  SatelliteFeedResult,
  SatelliteFrame,
  SatelliteRegion,
  SatelliteSourcePreference,
} from '../types/weather';

const EUMETSAT_WMS_BASE = 'https://view.eumetsat.int/geoserver/ows';
const EUROPE_BBOX_PARAM = `${EUROPE_WMS_BBOX.lonMin},${EUROPE_WMS_BBOX.latMin},${EUROPE_WMS_BBOX.lonMax},${EUROPE_WMS_BBOX.latMax}`;

function formatNoaaStamp(stamp: string): {utc: string; local: string} {
  // Format: YYYYDDDHHMM (e.g. 20263242350)
  const year = Number(stamp.slice(0, 4));
  const doy = Number(stamp.slice(4, 7));
  const hour = Number(stamp.slice(7, 9));
  const minute = Number(stamp.slice(9, 11));

  if (!Number.isFinite(year) || !Number.isFinite(doy) || !Number.isFinite(hour) || !Number.isFinite(minute)) {
    return {utc: stamp, local: stamp};
  }

  const date = new Date(Date.UTC(year, 0, 1, hour, minute, 0));
  date.setUTCDate(doy);

  const utcStr = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')} UTC`;
  const localStr = date.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return {utc: utcStr, local: `${localStr} hs`};
}

function formatUtcDateLabels(date: Date): {utc: string; local: string} {
  const utcStr = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')} UTC`;
  const localStr = date.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return {utc: utcStr, local: `${localStr} hs`};
}

function testImageLoad(url: string, timeoutMs = 9000): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      img.src = '';
      resolve(false);
    }, timeoutMs);

    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img.naturalWidth > 0);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

async function fetchDirectoryFrames(
  sat: 'GOES16' | 'GOES19',
  sectorPath: string,
  resolutionSuffix: string,
  sourceLabel: string,
  maxFrames = 18,
): Promise<SatelliteFrame[]> {
  const baseUrl = `https://cdn.star.nesdis.noaa.gov/${sat}/ABI/${sectorPath}/`;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(baseUrl, {signal: controller.signal, cache: 'no-store'});
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const html = await res.text();
    const regex = new RegExp(`(\\d{11})_${sat}-ABI-[a-z0-9]+-13-${resolutionSuffix}\\.jpg`, 'gi');
    const seen = new Set<string>();
    const matches: {stamp: string; filename: string}[] = [];

    let m: RegExpExecArray | null;
    while ((m = regex.exec(html)) !== null) {
      const filename = m[0];
      const stamp = m[1];
      if (!seen.has(filename)) {
        seen.add(filename);
        matches.push({stamp, filename});
      }
    }

    matches.sort((a, b) => a.stamp.localeCompare(b.stamp));
    const recent = matches.slice(-maxFrames);

    return recent.map((item) => {
      const parsed = formatNoaaStamp(item.stamp);
      return {
        url: `${baseUrl}${item.filename}`,
        timestampUtc: parsed.utc,
        labelLocal: parsed.local,
        sourceLabel,
      };
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchEumetsatLatestTimestamps(): Promise<{mtg?: Date; msg?: Date}> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7000);
  try {
    const url = `${EUMETSAT_WMS_BASE}?service=WMS&version=1.3.0&request=GetCapabilities`;
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) return {};
    const xml = await res.text();

    const extractDefaultTime = (layerName: string): Date | undefined => {
      const idx = xml.indexOf(`<Name>${layerName}</Name>`);
      if (idx === -1) return undefined;
      const chunk = xml.slice(idx, idx + 2200);
      const match = chunk.match(/<Dimension[^>]*name="time"[^>]*default="([^"]+)"/i);
      if (!match?.[1]) return undefined;
      const parsed = new Date(match[1]);
      return Number.isNaN(parsed.getTime()) ? undefined : parsed;
    };

    return {
      mtg: extractDefaultTime('mtg_fd:ir105_hrfi'),
      msg: extractDefaultTime('msg_fes:ir108'),
    };
  } catch {
    return {};
  } finally {
    window.clearTimeout(timeout);
  }
}

function buildEumetsatWmsUrl(
  layer: string,
  style: string,
  isoTime?: string,
  cacheBustSuffix = '',
): string {
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: `${layer},backgrounds:ne_10m_coastline,backgrounds:ne_boundary_lines_land`,
    styles: `${style},,`,
    bbox: EUROPE_BBOX_PARAM,
    width: '1200',
    height: '720',
    srs: 'EPSG:4326',
    format: 'image/png',
  });
  if (isoTime) {
    params.set('time', isoTime);
  }
  const extra = cacheBustSuffix ? `&${cacheBustSuffix.replace(/^\?/, '')}` : '';
  return `${EUMETSAT_WMS_BASE}?${params.toString()}${extra}`;
}

async function loadEuropeMeteosatFrames(
  preference: SatelliteSourcePreference,
  cacheBust: boolean,
): Promise<SatelliteFeedResult> {
  const suffix = cacheBust ? `t=${Date.now()}` : '';
  const timestamps = await fetchEumetsatLatestTimestamps();

  const fallbackNow = new Date(Date.now() - 25 * 60 * 1000);
  fallbackNow.setUTCMinutes(Math.floor(fallbackNow.getUTCMinutes() / 30) * 30, 0, 0);

  const candidates = [
    {
      key: 'eumetsat-mtg' as const,
      layer: 'mtg_fd:ir105_hrfi',
      style: 'mtg_fd:mtg_fd_ir105_hrfi_style_02',
      label: 'Meteosat MTG-I · Europa IR 10.5 µm',
      latestDate: timestamps.mtg ?? fallbackNow,
    },
    {
      key: 'eumetsat-msg' as const,
      layer: 'msg_fes:ir108',
      style: '',
      label: 'Meteosat MSG · Europa IR 10.8 µm',
      latestDate: timestamps.msg ?? fallbackNow,
    },
  ];

  const ordered =
    preference === 'eumetsat-msg' ? [candidates[1], candidates[0]] : [candidates[0], candidates[1]];
  const preferredKey = ordered[0].key;

  for (const cand of ordered) {
    const frames: SatelliteFrame[] = [];
    // 6 frames spaced 30 min apart (2.5h European sequence, safe under EUMETSAT rate limits)
    for (let i = 5; i >= 0; i--) {
      const frameDate = new Date(cand.latestDate.getTime() - i * 30 * 60 * 1000);
      const labels = formatUtcDateLabels(frameDate);
      frames.push({
        url: buildEumetsatWmsUrl(
          cand.layer,
          cand.style,
          frameDate.toISOString(),
          i === 0 ? suffix : '',
        ),
        timestampUtc: labels.utc,
        labelLocal: labels.local,
        sourceLabel: cand.label,
      });
    }

    const latestOk = await testImageLoad(frames[frames.length - 1].url, 10000);
    if (latestOk) {
      const usedFallback = cand.key !== preferredKey;
      return {
        frames,
        activeSource: cand.label,
        region: 'europe',
        isFullDisk: false,
        usedFallback,
        fallbackNotice: usedFallback
          ? `Capa MTG-I no disponible; usando respaldo europeo (${cand.label}).`
          : undefined,
      };
    }

    // Single-frame default TIME fallback
    const defaultUrl = buildEumetsatWmsUrl(cand.layer, cand.style, undefined, suffix);
    const defaultOk = await testImageLoad(defaultUrl, 10000);
    if (defaultOk) {
      const nowLabels = formatUtcDateLabels(cand.latestDate);
      return {
        frames: [
          {
            url: defaultUrl,
            timestampUtc: nowLabels.utc,
            labelLocal: 'Última captura',
            sourceLabel: cand.label,
          },
        ],
        activeSource: cand.label,
        region: 'europe',
        isFullDisk: false,
        usedFallback: true,
        fallbackNotice: `Secuencia temporal limitada; mostrando última captura europea (${cand.label}).`,
      };
    }
  }

  // Fallback to GOES-East Full Disk if EUMETSAT is unreachable
  const fdFallback = await loadNoaaGoesFrames('goes19-fd', 'europe', cacheBust);
  return {
    ...fdFallback,
    usedFallback: true,
    fallbackNotice: 'EUMETSAT Meteosat no respondió; mostrando vista satelital Full Disk de respaldo.',
  };
}

async function loadNoaaGoesFrames(
  preference: SatelliteSourcePreference,
  region: SatelliteRegion,
  cacheBust: boolean,
): Promise<SatelliteFeedResult> {
  const suffix = cacheBust ? `?t=${Date.now()}` : '';

  const candidates: Array<{
    key: string;
    sat: 'GOES16' | 'GOES19';
    sectorPath: string;
    res: string;
    isFullDisk: boolean;
    latestFallback: string;
    label: string;
  }> = [
    {
      key: 'goes16-ssa',
      sat: 'GOES16',
      sectorPath: 'SECTOR/ssa/13',
      res: '1800x1080',
      isFullDisk: false,
      latestFallback: 'https://cdn.star.nesdis.noaa.gov/GOES16/ABI/SECTOR/ssa/13/latest.jpg',
      label: 'GOES-16 · SSA Banda 13 IR',
    },
    {
      key: 'goes19-ssa',
      sat: 'GOES19',
      sectorPath: 'SECTOR/ssa/13',
      res: '1800x1080',
      isFullDisk: false,
      latestFallback: 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/ssa/13/latest.jpg',
      label: 'GOES-19 (GOES-East) · SSA Banda 13 IR',
    },
    {
      key: 'goes19-fd',
      sat: 'GOES19',
      sectorPath: 'FD/13',
      res: '1808x1808',
      isFullDisk: true,
      latestFallback: 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/13/latest.jpg',
      label: 'GOES-19 · Full Disk FD/13 IR',
    },
  ];

  let ordered = candidates;
  if (preference === 'auto' || preference === 'goes19-ssa') {
    ordered = [candidates[1], candidates[0], candidates[2]];
  } else if (preference === 'goes16-ssa') {
    ordered = [candidates[0], candidates[1], candidates[2]];
  } else if (preference === 'goes19-fd') {
    ordered = [candidates[2], candidates[1], candidates[0]];
  }

  const preferredKey = ordered[0].key;

  for (const candidate of ordered) {
    try {
      const frames = await fetchDirectoryFrames(
        candidate.sat,
        candidate.sectorPath,
        candidate.res,
        candidate.label,
        18,
      );
      if (frames.length > 0) {
        const lastIndex = frames.length - 1;
        if (cacheBust) {
          frames[lastIndex] = {
            ...frames[lastIndex],
            url: `${frames[lastIndex].url}${suffix}`,
          };
        }
        const usedFallback = candidate.key !== preferredKey;
        return {
          frames,
          activeSource: candidate.label,
          region,
          isFullDisk: candidate.isFullDisk,
          usedFallback,
          fallbackNotice: usedFallback
            ? `Fuente principal no disponible; usando respaldo automático (${candidate.label}).`
            : undefined,
        };
      }
    } catch {
      // Directory listing failed or blocked; try latest.jpg image probe below
    }

    const latestUrl = `${candidate.latestFallback}${suffix}`;
    const ok = await testImageLoad(latestUrl);
    if (ok) {
      const now = new Date();
      const usedFallback = candidate.key !== preferredKey;
      return {
        frames: [
          {
            url: latestUrl,
            timestampUtc: `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')} UTC`,
            labelLocal: 'Última captura',
            sourceLabel: candidate.label,
          },
        ],
        activeSource: candidate.label,
        region,
        isFullDisk: candidate.isFullDisk,
        usedFallback,
        fallbackNotice: usedFallback
          ? `Secuencia temporal no disponible; mostrando última imagen (${candidate.label}).`
          : 'Secuencia temporal limitada; mostrando imagen más reciente.',
      };
    }
  }

  throw new Error(
    'No se pudieron cargar las imágenes satelitales (GOES-East / Meteosat). Verificá tu conexión e intentá nuevamente.',
  );
}

export async function loadSatelliteFrames(
  preference: SatelliteSourcePreference = 'auto',
  region: SatelliteRegion = 'south-america',
  cacheBust = false,
): Promise<SatelliteFeedResult> {
  if (preference === 'goes19-fd') {
    return loadNoaaGoesFrames('goes19-fd', region, cacheBust);
  }
  if (preference === 'goes19-ssa' || preference === 'goes16-ssa') {
    return loadNoaaGoesFrames(preference, 'south-america', cacheBust);
  }
  if (region === 'europe' || preference === 'eumetsat-mtg' || preference === 'eumetsat-msg') {
    return loadEuropeMeteosatFrames(preference, cacheBust);
  }
  return loadNoaaGoesFrames(preference, 'south-america', cacheBust);
}
