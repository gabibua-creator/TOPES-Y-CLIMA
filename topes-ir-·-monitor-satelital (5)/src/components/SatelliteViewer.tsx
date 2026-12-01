import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Crosshair,
  ExternalLink,
  Layers,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
} from 'lucide-react';
import {
  detectSatelliteRegion,
  projectLatLonToGoesEast,
  projectLatLonToSatellite,
} from '../constants/satelliteGeo';
import {loadSatelliteFrames} from '../services/satellite';
import {
  PresetLocation,
  SatelliteFeedResult,
  SatelliteRegion,
  SatelliteSourcePreference,
} from '../types/weather';

const SPEED_OPTIONS = [
  {label: '0.5×', ms: 900},
  {label: '1×', ms: 500},
  {label: '2×', ms: 260},
  {label: '4×', ms: 130},
];

const SOUTH_AMERICA_SOURCE_OPTIONS: {id: SatelliteSourcePreference; label: string}[] = [
  {id: 'auto', label: 'Auto (SSA 13)'},
  {id: 'goes19-ssa', label: 'GOES-19 SSA'},
  {id: 'goes16-ssa', label: 'GOES-16 SSA'},
  {id: 'goes19-fd', label: 'Full Disk FD'},
];

const EUROPE_SOURCE_OPTIONS: {id: SatelliteSourcePreference; label: string}[] = [
  {id: 'auto', label: 'Auto (Meteosat)'},
  {id: 'eumetsat-mtg', label: 'MTG-I Europa'},
  {id: 'eumetsat-msg', label: 'MSG IR 10.8'},
  {id: 'goes19-fd', label: 'Full Disk FD'},
];

interface SatelliteViewerProps {
  selectedLocation: PresetLocation;
}

export const SatelliteViewer: React.FC<SatelliteViewerProps> = ({selectedLocation}) => {
  const targetRegion: SatelliteRegion = useMemo(
    () => detectSatelliteRegion(selectedLocation.lat, selectedLocation.lon),
    [selectedLocation.lat, selectedLocation.lon],
  );

  const preferFullDiskAuto = useMemo(() => {
    if (targetRegion === 'europe') return false;
    const ssa = projectLatLonToGoesEast(selectedLocation.lat, selectedLocation.lon, false);
    if (ssa.inFrame) return false;
    const fd = projectLatLonToGoesEast(selectedLocation.lat, selectedLocation.lon, true);
    return fd.visible && fd.inFrame;
  }, [selectedLocation.lat, selectedLocation.lon, targetRegion]);

  const [preference, setPreference] = useState<SatelliteSourcePreference>(() =>
    preferFullDiskAuto ? 'goes19-fd' : 'auto',
  );
  const prevLocationKeyRef = useRef<string>(
    `${targetRegion}_${preferFullDiskAuto ? 'fd' : 'sec'}`,
  );

  const [feed, setFeed] = useState<SatelliteFeedResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMs] = useState<number>(500);
  const [preloadedCount, setPreloadedCount] = useState<number>(0);
  const [imageLoadFailed, setImageLoadFailed] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{w: number; h: number}>({w: 0, h: 0});

  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{x: number; y: number}>({x: 0, y: 0});
  const lastAutoLocationKeyRef = useRef<string>('');
  const lastTouchFullscreenAtRef = useRef<number>(0);

  const touchStateRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startDist: number;
    startScale: number;
    startX: number;
    startY: number;
    startMidX: number;
    startMidY: number;
    startOffsetX: number;
    startOffsetY: number;
    lastTap: number;
    movedDuringTouch: boolean;
  }>({
    mode: 'none',
    startDist: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    startMidX: 0,
    startMidY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    lastTap: 0,
    movedDuringTouch: false,
  });
  const prevRenderedBoxRef = useRef<{w: number; h: number}>({w: 0, h: 0});

  useEffect(() => {
    const nextKey = `${targetRegion}_${preferFullDiskAuto ? 'fd' : 'sec'}`;
    if (prevLocationKeyRef.current !== nextKey) {
      prevLocationKeyRef.current = nextKey;
      setPreference(preferFullDiskAuto ? 'goes19-fd' : 'auto');
      lastAutoLocationKeyRef.current = '';
    }
  }, [targetRegion, preferFullDiskAuto]);

  const sourceOptions =
    targetRegion === 'europe' ? EUROPE_SOURCE_OPTIONS : SOUTH_AMERICA_SOURCE_OPTIONS;

  const isFullDisk = useMemo(() => {
    if (preference === 'goes19-fd') return true;
    return feed?.isFullDisk ?? false;
  }, [preference, feed]);

  const activeRegion = feed?.region ?? targetRegion;
  const imageAspect = isFullDisk ? 1 : 1800 / 1080;

  const renderedBox = useMemo(() => {
    const {w, h} = viewportSize;
    if (w <= 0 || h <= 0) return {w: 0, h: 0};
    if (w / h > imageAspect) {
      return {w: h * imageAspect, h};
    }
    return {w, h: w / imageAspect};
  }, [viewportSize, imageAspect]);

  const projection = useMemo(
    () =>
      projectLatLonToSatellite(
        selectedLocation.lat,
        selectedLocation.lon,
        activeRegion,
        isFullDisk,
      ),
    [selectedLocation.lat, selectedLocation.lon, activeRegion, isFullDisk],
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewportSize({w: el.clientWidth, h: el.clientHeight});
    };
    updateSize();
    const rafId = window.requestAnimationFrame(updateSize);
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isFullscreen]);

  // Cerrar pantalla completa con Escape y bloquear scroll de fondo mientras está activa
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const clampOffset = useCallback(
    (x: number, y: number, targetScale: number) => {
      if (targetScale <= 1 || viewportSize.w <= 0 || viewportSize.h <= 0) {
        return {x: 0, y: 0};
      }
      const scaledW = renderedBox.w * targetScale;
      const scaledH = renderedBox.h * targetScale;
      const maxX = Math.max(0, (scaledW - viewportSize.w) / 2 + 24);
      const maxY = Math.max(0, (scaledH - viewportSize.h) / 2 + 24);
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    [renderedBox, viewportSize],
  );

  const centerOnLocation = useCallback(
    (targetScale = 2.4) => {
      if (!projection.visible || !projection.inFrame || renderedBox.w <= 0 || renderedBox.h <= 0) {
        setScale(1);
        setOffset({x: 0, y: 0});
        return;
      }
      const px = (projection.xn - 0.5) * renderedBox.w;
      const py = (projection.yn - 0.5) * renderedBox.h;
      const rawX = -px * targetScale;
      const rawY = -py * targetScale;
      setScale(targetScale);
      setOffset(clampOffset(rawX, rawY, targetScale));
    },
    [projection, renderedBox, clampOffset],
  );

  useEffect(() => {
    const prev = prevRenderedBoxRef.current;
    if (
      prev.w > 0 &&
      prev.h > 0 &&
      renderedBox.w > 0 &&
      renderedBox.h > 0 &&
      (prev.w !== renderedBox.w || prev.h !== renderedBox.h)
    ) {
      const rx = renderedBox.w / prev.w;
      const ry = renderedBox.h / prev.h;
      setOffset((off) => clampOffset(off.x * rx, off.y * ry, scale));
    }
    prevRenderedBoxRef.current = renderedBox;
  }, [renderedBox, scale, clampOffset]);

  useEffect(() => {
    if (renderedBox.w <= 0 || renderedBox.h <= 0) return;
    const key = `${selectedLocation.id}_${selectedLocation.lat.toFixed(4)}_${selectedLocation.lon.toFixed(4)}_${activeRegion}_${isFullDisk ? 'fd' : 'sector'}`;
    if (lastAutoLocationKeyRef.current === key) return;
    lastAutoLocationKeyRef.current = key;

    if (projection.visible && projection.inFrame) {
      centerOnLocation(isFullDisk ? 2.8 : 2.4);
    } else {
      setScale(1);
      setOffset({x: 0, y: 0});
    }
  }, [
    selectedLocation,
    activeRegion,
    isFullDisk,
    projection,
    renderedBox.w,
    renderedBox.h,
    centerOnLocation,
  ]);

  const fetchFeed = useCallback(
    async (cacheBust = false) => {
      let cancelled = false;
      setLoading(true);
      setError(null);
      setImageLoadFailed(false);
      setPreloadedCount(0);

      try {
        const result = await loadSatelliteFrames(preference, targetRegion, cacheBust);
        if (cancelled) return;
        setFeed(result);
        setFrameIndex(Math.max(0, result.frames.length - 1));
        setIsPlaying(result.frames.length > 1);

        if (result.region === 'europe') {
          let loaded = 0;
          for (const f of result.frames) {
            if (cancelled) break;
            await new Promise<void>((resolve) => {
              const img = new Image();
              img.onload = () => {
                loaded += 1;
                if (!cancelled) setPreloadedCount(loaded);
                resolve();
              };
              img.onerror = () => {
                loaded += 1;
                if (!cancelled) setPreloadedCount(loaded);
                resolve();
              };
              img.src = f.url;
            });
          }
        } else {
          let loaded = 0;
          result.frames.forEach((f) => {
            const img = new Image();
            img.onload = () => {
              loaded += 1;
              if (!cancelled) setPreloadedCount(loaded);
            };
            img.onerror = () => {
              loaded += 1;
              if (!cancelled) setPreloadedCount(loaded);
            };
            img.src = f.url;
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudo conectar para descargar las imágenes satelitales.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }

      return () => {
        cancelled = true;
      };
    },
    [preference, targetRegion],
  );

  useEffect(() => {
    void fetchFeed(false);
  }, [fetchFeed]);

  useEffect(() => {
    if (!isPlaying || !feed || feed.frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % feed.frames.length);
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, feed, speedMs]);

  const zoomAroundPoint = useCallback(
    (nextRawScale: number, focalX = 0, focalY = 0) => {
      const nextScale = Math.max(1, Math.min(4.5, Number(nextRawScale.toFixed(2))));
      if (nextScale <= 1) {
        setScale(1);
        setOffset({x: 0, y: 0});
        return;
      }
      const factor = nextScale / scale;
      const nextX = (offset.x - focalX) * factor + focalX;
      const nextY = (offset.y - focalY) * factor + focalY;
      setScale(nextScale);
      setOffset(clampOffset(nextX, nextY, nextScale));
    },
    [scale, offset, clampOffset],
  );

  const adjustZoom = (delta: number) => {
    zoomAroundPoint(scale + delta, 0, 0);
  };

  const resetZoom = () => {
    setScale(1);
    setOffset({x: 0, y: 0});
  };

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => !prev);
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const ts = touchStateRef.current;
    ts.movedDuringTouch = false;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const rect = viewportRef.current?.getBoundingClientRect();
      const midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      ts.mode = 'pinch';
      ts.startDist = Math.hypot(dx, dy);
      ts.startScale = scale;
      ts.startMidX = rect ? midClientX - (rect.left + rect.width / 2) : 0;
      ts.startMidY = rect ? midClientY - (rect.top + rect.height / 2) : 0;
      ts.startOffsetX = offset.x;
      ts.startOffsetY = offset.y;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - ts.lastTap < 300) {
        lastTouchFullscreenAtRef.current = now;
        toggleFullscreen();
        ts.lastTap = 0;
        ts.mode = 'none';
        return;
      }
      ts.lastTap = now;
      ts.mode = 'pan';
      ts.startX = e.touches[0].clientX;
      ts.startY = e.touches[0].clientY;
      ts.startOffsetX = offset.x;
      ts.startOffsetY = offset.y;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const ts = touchStateRef.current;
    if (ts.mode === 'pinch' && e.touches.length === 2 && ts.startDist > 0) {
      ts.movedDuringTouch = true;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextScale = Math.max(1, Math.min(4.5, ts.startScale * (dist / ts.startDist)));
      const factor = nextScale / ts.startScale;
      const nextX = (ts.startOffsetX - ts.startMidX) * factor + ts.startMidX;
      const nextY = (ts.startOffsetY - ts.startMidY) * factor + ts.startMidY;
      setScale(nextScale);
      setOffset(clampOffset(nextX, nextY, nextScale));
    } else if (ts.mode === 'pan' && e.touches.length === 1 && scale > 1) {
      const dx = e.touches[0].clientX - ts.startX;
      const dy = e.touches[0].clientY - ts.startY;
      if (Math.hypot(dx, dy) > 8) {
        ts.movedDuringTouch = true;
      }
      setOffset(clampOffset(ts.startOffsetX + dx, ts.startOffsetY + dy, scale));
    }
  };

  const handleTouchEnd = () => {
    touchStateRef.current.mode = 'none';
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (Date.now() - lastTouchFullscreenAtRef.current < 500) return;
    toggleFullscreen();
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || scale <= 1) return;
    const ts = touchStateRef.current;
    ts.mode = 'pan';
    ts.startX = e.clientX;
    ts.startY = e.clientY;
    ts.startOffsetX = offset.x;
    ts.startOffsetY = offset.y;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const ts = touchStateRef.current;
    if (ts.mode !== 'pan' || scale <= 1) return;
    const dx = e.clientX - ts.startX;
    const dy = e.clientY - ts.startY;
    setOffset(clampOffset(ts.startOffsetX + dx, ts.startOffsetY + dy, scale));
  };

  const handleMouseUp = () => {
    touchStateRef.current.mode = 'none';
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && scale === 1 && e.deltaY > 0) return;
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    const fx = rect ? e.clientX - (rect.left + rect.width / 2) : 0;
    const fy = rect ? e.clientY - (rect.top + rect.height / 2) : 0;
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    zoomAroundPoint(scale + delta, fx, fy);
  };

  const currentFrame = feed?.frames[frameIndex] ?? null;
  const totalFrames = feed?.frames.length ?? 0;

  const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${selectedLocation.lat},${selectedLocation.lon}`;

  const solarDays = useMemo(() => {
    const rad = Math.PI / 180;
    const deg = 180 / Math.PI;
    const latRad = selectedLocation.lat * rad;

    const getLocationTimeZone = (lat: number, lon: number): string => {
      const locWithTz = selectedLocation as PresetLocation & {timezone?: string};
      if (locWithTz.timezone) return locWithTz.timezone;

      // Europa occidental / central (España, Portugal, Francia, etc.)
      if (lat >= 35 && lat <= 72 && lon >= -12 && lon <= 18) {
        return 'Europe/Madrid';
      }
      // Argentina
      if (lat >= -56 && lat <= -21 && lon >= -74 && lon <= -53) {
        return 'America/Argentina/Buenos_Aires';
      }
      // Fallback por longitud aproximada si la zona no está definida
      const approxOffsetHours = Math.round(lon / 15);
      const sign = approxOffsetHours >= 0 ? '-' : '+';
      return `Etc/GMT${sign}${Math.abs(approxOffsetHours)}`;
    };

    const timeZone = getLocationTimeZone(selectedLocation.lat, selectedLocation.lon);

    const getOffsetHoursForDate = (utcDate: Date, tz: string): number => {
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(utcDate);

        const getPart = (type: string) =>
          Number(parts.find((p) => p.type === type)?.value ?? 0);

        const yr = getPart('year');
        const mo = getPart('month');
        const da = getPart('day');
        const hr = getPart('hour') % 24;
        const mi = getPart('minute');

        const localAsUtcMs = Date.UTC(yr, mo - 1, da, hr, mi, 0);
        return (localAsUtcMs - utcDate.getTime()) / 3600000;
      } catch {
        return -utcDate.getTimezoneOffset() / 60;
      }
    };

    const getSolarTimes = (dateObj: Date) => {
      const startOfYear = new Date(dateObj.getFullYear(), 0, 0);
      const dayOfYear = Math.floor((dateObj.getTime() - startOfYear.getTime()) / 86400000);
      const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

      const eqTime =
        229.18 *
        (0.000075 +
          0.001868 * Math.cos(gamma) -
          0.032077 * Math.sin(gamma) -
          0.014615 * Math.cos(2 * gamma) -
          0.040849 * Math.sin(2 * gamma));

      const decl =
        0.006918 -
        0.399912 * Math.cos(gamma) +
        0.070257 * Math.sin(gamma) -
        0.006758 * Math.cos(2 * gamma) +
        0.000907 * Math.sin(2 * gamma) -
        0.002697 * Math.cos(3 * gamma) +
        0.00148 * Math.sin(3 * gamma);

      const zenithRad = 90.833 * rad;
      const cosHa =
        (Math.cos(zenithRad) - Math.sin(latRad) * Math.sin(decl)) /
        (Math.cos(latRad) * Math.cos(decl));

      if (cosHa >= 1) {
        return {
          sunriseText: '--:--',
          sunsetText: '--:--',
          durationMin: 0,
        };
      }
      if (cosHa <= -1) {
        return {
          sunriseText: '00:00',
          sunsetText: '23:59',
          durationMin: 24 * 60,
        };
      }

      const haDeg = Math.acos(cosHa) * deg;
      const noonUtcSample = new Date(
        Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), 12, 0, 0),
      );
      const tzHours = getOffsetHoursForDate(noonUtcSample, timeZone);

      const solarNoonMin = 720 - 4 * selectedLocation.lon - eqTime + tzHours * 60;
      const sunriseMin = solarNoonMin - haDeg * 4;
      const sunsetMin = solarNoonMin + haDeg * 4;

      const fmtClock = (minsFromMidnight: number) => {
        const wrapped = ((Math.round(minsFromMidnight) % 1440) + 1440) % 1440;
        const hh = Math.floor(wrapped / 60);
        const mm = wrapped % 60;
        return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      };

      return {
        sunriseText: fmtClock(sunriseMin),
        sunsetText: fmtClock(sunsetMin),
        durationMin: sunsetMin - sunriseMin,
      };
    };

    const formatDuration = (mins: number): string => {
      const totalSec = Math.round(mins * 60);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      return `${h}h ${String(m).padStart(2, '0')}m`;
    };

    const formatDeltaSec = (deltaMin: number): string => {
      const sec = Math.round(deltaMin * 60);
      const sign = sec > 0 ? '+' : sec < 0 ? '-' : '±';
      const absSec = Math.abs(sec);
      const m = Math.floor(absSec / 60);
      const s = absSec % 60;
      if (m === 0) return `${sign}${s}s`;
      return `${sign}${m}m ${String(s).padStart(2, '0')}s`;
    };

    const baseDate = new Date();
    baseDate.setHours(12, 0, 0, 0);

    return Array.from({length: 21}, (_, i) => {
      const offset = i - 10;
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + offset);
      const prevD = new Date(d);
      prevD.setDate(d.getDate() - 1);

      const currentSolar = getSolarTimes(d);
      const prevSolar = getSolarTimes(prevD);
      const deltaMin = currentSolar.durationMin - prevSolar.durationMin;

      return {
        key: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`,
        offset,
        isToday: offset === 0,
        label:
          offset === 0
            ? 'Hoy'
            : d.toLocaleDateString('es-AR', {
                weekday: 'short',
                day: '2-digit',
                month: 'short',
              }),
        sunriseText: currentSolar.sunriseText,
        sunsetText: currentSolar.sunsetText,
        durationText: formatDuration(currentSolar.durationMin),
        deltaText: formatDeltaSec(deltaMin),
        isGrowing: deltaMin > 0.01,
        isShrinking: deltaMin < -0.01,
      };
    });
  }, [selectedLocation]);

  const playbackControls = (
    <div
      className={`p-3.5 border-t border-slate-800/90 bg-[#0F141F] space-y-3 ${
        isFullscreen ? 'pb-[calc(env(safe-area-inset-bottom,0px)+14px)]' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          disabled={totalFrames <= 1}
          aria-label={isPlaying ? 'Pausar secuencia' : 'Reproducir secuencia'}
          className="min-h-[44px] min-w-[48px] px-3.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-cyan-400 active:scale-[0.97] transition-all disabled:opacity-40 shrink-0 cursor-pointer"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          <span>{isPlaying ? 'Pausa' : 'Play'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setFrameIndex((i) => (totalFrames > 0 ? (i - 1 + totalFrames) % totalFrames : 0));
          }}
          disabled={totalFrames <= 1}
          aria-label="Cuadro anterior"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-800 disabled:opacity-40 shrink-0 cursor-pointer"
        >
          <SkipBack className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0">
          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={frameIndex}
            disabled={totalFrames <= 1}
            aria-label="Línea de tiempo satelital"
            onChange={(e) => {
              setIsPlaying(false);
              setFrameIndex(Number(e.target.value));
            }}
            className="meteo-slider"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setFrameIndex((i) => (totalFrames > 0 ? (i + 1) % totalFrames : 0));
          }}
          disabled={totalFrames <= 1}
          aria-label="Cuadro siguiente"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-800 disabled:opacity-40 shrink-0 cursor-pointer"
        >
          <SkipForward className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-400 font-mono-tabular">
          <span>
            Cuadro {totalFrames > 0 ? frameIndex + 1 : 0}/{totalFrames}
          </span>
          {totalFrames > 1 && preloadedCount < totalFrames && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-400">Cargando {preloadedCount}/{totalFrames}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="text-slate-500">
            {isFullscreen
              ? 'Tocá 2 veces para volver'
              : 'Tocá 2 veces para pantalla completa'}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 p-0.5 rounded-lg">
          <span className="text-[11px] text-slate-400 px-2">Velocidad</span>
          {SPEED_OPTIONS.map((sp) => (
            <button
              key={sp.label}
              type="button"
              onClick={() => setSpeedMs(sp.ms)}
              className={`min-h-[32px] px-2.5 rounded-md font-mono-tabular text-xs font-medium transition-colors cursor-pointer ${
                speedMs === sp.ms
                  ? 'bg-slate-700 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-100 tracking-tight">
            {targetRegion === 'europe'
              ? 'Satélite Topes Nubosos · Meteosat Europa IR'
              : 'Satélite Topes Nubosos · Banda 13 IR'}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {feed ? (
              <>
                <span>{feed.activeSource}</span>
                <span aria-hidden="true"> · </span>
                <span>
                  {projection.inFrame
                    ? `Enfoque sobre ${selectedLocation.shortName} (${selectedLocation.lat.toFixed(2)}, ${selectedLocation.lon.toFixed(2)})`
                    : targetRegion === 'europe'
                      ? 'Cobertura Europea · EUMETSAT'
                      : 'Sudamérica Sur / Río de la Plata'}
                </span>
              </>
            ) : targetRegion === 'europe' ? (
              'Canal infrarrojo térmico · Meteosat EUMETSAT (Europa)'
            ) : (
              'Canal infrarrojo limpio 10.3 µm · NOAA/STAR'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0F141F] border border-slate-800">
            {sourceOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreference(opt.id)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  preference === opt.id
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void fetchFeed(true)}
            disabled={loading}
            aria-label="Actualizar imagen satelital"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#0F141F] border border-slate-800 text-slate-100 hover:bg-slate-800 active:scale-[0.97] transition-all flex items-center justify-center gap-1.5 text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          <a
            href={streetViewUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir Street View de ${selectedLocation.shortName}`}
            title={`Abrir Street View de ${selectedLocation.shortName}`}
            className="min-h-[44px] px-3 rounded-xl bg-[#0F141F] border border-slate-800 text-slate-100 hover:bg-slate-800 active:scale-[0.97] transition-all flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Street View</span>
          </a>
        </div>
      </div>

      {feed?.fallbackNotice && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-950/50 border border-amber-800/60 text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span>{feed.fallbackNotice}</span>
        </div>
      )}

      {!projection.inFrame && (
        <div className="px-3.5 py-2 rounded-xl bg-[#0F141F] border border-slate-800 text-slate-300 text-xs">
          La ubicación actual ({selectedLocation.shortName}) está fuera de la cobertura de este sector. Se muestra la vista general.
        </div>
      )}

      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-[#05070B] flex flex-col'
            : 'rounded-2xl bg-[#0B0F17] border border-slate-800 overflow-hidden'
        }
      >
        <div
          ref={viewportRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={handleDoubleClick}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          style={{touchAction: 'none'}}
          className={`relative w-full bg-[#05070B] overflow-hidden select-none flex items-center justify-center ${
            isFullscreen
              ? 'flex-1 min-h-0'
              : 'aspect-[4/3] sm:aspect-[16/10] lg:aspect-auto lg:h-[clamp(460px,66dvh,780px)]'
          } ${scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
        >
          {loading && !currentFrame ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <RefreshCw className="w-7 h-7 text-cyan-400 animate-spin" />
              <p className="text-sm text-slate-300 font-medium">
                {targetRegion === 'europe'
                  ? 'Conectando con EUMETSAT Meteosat…'
                  : 'Conectando con NOAA/STAR…'}
              </p>
              <p className="text-xs text-slate-500">
                {targetRegion === 'europe'
                  ? 'Descargando secuencia infrarroja europea'
                  : 'Descargando secuencia infrarroja Banda 13'}
              </p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center max-w-sm">
              <AlertTriangle className="w-8 h-8 text-rose-400" />
              <p className="text-sm font-semibold text-slate-100">Error al cargar satélite</p>
              <p className="text-xs text-slate-400 leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={() => void fetchFeed(true)}
                className="mt-1 min-h-[44px] px-4 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                Reintentar conexión
              </button>
            </div>
          ) : currentFrame && !imageLoadFailed ? (
            <div
              style={{
                width: renderedBox.w > 0 ? `${renderedBox.w}px` : '100%',
                height: renderedBox.h > 0 ? `${renderedBox.h}px` : '100%',
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                transformOrigin: 'center center',
                transition:
                  touchStateRef.current.mode === 'none'
                    ? 'transform 160ms cubic-bezier(0.16,1,0.3,1)'
                    : 'none',
              }}
              className="relative shrink-0 will-change-transform"
            >
              <img
                src={currentFrame.url}
                alt={`Topes nubosos infrarrojos ${currentFrame.sourceLabel} ${currentFrame.timestampUtc}`}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setImageLoadFailed(true)}
                className="w-full h-full object-fill block"
              />

              {projection.visible && projection.inFrame && (
                <div
                  style={{
                    left: `${projection.xn * 100}%`,
                    top: `${projection.yn * 100}%`,
                    transform: `translate(-50%, -50%) scale(${1 / scale})`,
                    transformOrigin: 'center center',
                  }}
                  className="pointer-events-none absolute z-10 w-5 h-5"
                >
                  <div className="w-5 h-5 rounded-full border-2 border-cyan-300 bg-cyan-500/20 shadow-[0_0_0_1px_rgba(7,9,14,0.9)] flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
                  </div>
                  <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-1.5 py-0.5 rounded bg-[#07090E]/85 border border-slate-700/80 text-[10px] font-medium text-cyan-200 whitespace-nowrap">
                    {selectedLocation.shortName}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 p-6 text-center">
              <Layers className="w-7 h-7 text-slate-500" />
              <p className="text-sm text-slate-300">No se pudo renderizar el cuadro satelital</p>
              <button
                type="button"
                onClick={() => void fetchFeed(true)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800 text-slate-100 text-xs font-medium hover:bg-slate-700 cursor-pointer"
              >
                Recargar fuente
              </button>
            </div>
          )}

          {currentFrame && !error && (
            <div
              className={`pointer-events-none absolute left-2.5 px-2.5 py-1.5 rounded-lg bg-[#07090E]/85 backdrop-blur-sm border border-slate-800/80 text-xs flex items-center gap-2 ${
                isFullscreen ? 'top-[calc(env(safe-area-inset-top,0px)+10px)]' : 'top-2.5'
              }`}
            >
              <span className="font-mono-tabular font-semibold text-cyan-300">
                {currentFrame.labelLocal}
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-slate-300">{currentFrame.timestampUtc}</span>
            </div>
          )}

          {isFullscreen && (
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              onTouchStart={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label="Salir de pantalla completa"
              title="Salir de pantalla completa"
              className="absolute top-[calc(env(safe-area-inset-top,0px)+10px)] right-2.5 min-h-[40px] px-3 rounded-xl bg-[#07090E]/85 backdrop-blur-sm border border-slate-800/90 text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              <Minimize2 className="w-4 h-4 text-cyan-300" />
              <span>Salir</span>
            </button>
          )}

          <div
            onTouchStart={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            className="absolute bottom-2.5 right-2.5 flex items-center gap-1 bg-[#07090E]/85 backdrop-blur-sm border border-slate-800/90 p-1 rounded-xl"
          >
            {projection.inFrame && (
              <button
                type="button"
                onClick={() => centerOnLocation(isFullDisk ? 2.8 : 2.4)}
                aria-label="Enfocar sobre mi zona"
                title={`Centrar sobre ${selectedLocation.shortName}`}
                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-cyan-300 hover:bg-slate-800 cursor-pointer"
              >
                <Crosshair className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => adjustZoom(-0.6)}
              disabled={scale <= 1}
              aria-label="Alejar imagen"
              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="font-mono-tabular text-xs text-slate-300 px-1 min-w-[38px] text-center">
              {scale.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(0.6)}
              disabled={scale >= 4.5}
              aria-label="Acercar imagen"
              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            {scale > 1 && (
              <button
                type="button"
                onClick={resetZoom}
                aria-label="Vista general 1.0x"
                title="Vista general (1.0×)"
                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {playbackControls}
      </div>

      <section className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
            <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Luz Solar · 10 Días Antes y 10 Días Después</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {selectedLocation.shortName} ({selectedLocation.lat.toFixed(2)}, {selectedLocation.lon.toFixed(2)}) · Duración del día, variación diaria, amanecer y atardecer
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1.5 -mx-1 px-1 snap-x">
          {solarDays.map((item) => (
            <div
              key={item.key}
              className={`snap-start min-w-[96px] rounded-xl p-2.5 border flex flex-col items-center gap-1 shrink-0 ${
                item.isToday
                  ? 'bg-[#121C2D] border-amber-400/70'
                  : 'bg-[#0A0E17] border-slate-800/90'
              }`}
            >
              <span className="text-[11px] font-medium text-slate-300">{item.label}</span>
              <span className="text-[10px] text-slate-500 leading-none">
                {item.offset === 0
                  ? 'GPS'
                  : item.offset < 0
                    ? `${item.offset}d`
                    : `+${item.offset}d`}
              </span>
              <Sun className="w-4 h-4 text-amber-400 my-0.5" aria-hidden="true" />
              <span className="font-mono-tabular text-xs font-bold text-slate-100">
                {item.durationText}
              </span>
              <span
                className={`font-mono-tabular text-[11px] font-semibold leading-none ${
                  item.isGrowing
                    ? 'text-emerald-400'
                    : item.isShrinking
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }`}
              >
                {item.deltaText}
              </span>
              <div className="w-full pt-1 mt-0.5 border-t border-slate-800/80 flex items-center justify-between gap-1 text-[10px] font-mono-tabular text-slate-400 leading-none">
                <span title="Amanecer">↑{item.sunriseText}</span>
                <span title="Atardecer">↓{item.sunsetText}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
