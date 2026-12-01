import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudRain,
  Compass,
  Crosshair,
  Layers,
  Navigation,
  Pause,
  Play,
  RefreshCw,
  Satellite,
  SkipBack,
  SkipForward,
  Wind,
} from 'lucide-react';
import {degreesToCardinal} from '../constants/locations';
import {fetchRainViewerRadar} from '../services/meteo';
import {
  LeafletMapInstance,
  LeafletMarkerInstance,
  LeafletTileLayerInstance,
  OpenMeteoForecast,
  PresetLocation,
  RainViewerData,
} from '../types/weather';
import {CloudOverlayCanvas} from './CloudOverlayCanvas';
import {CloudVerticalCrossSection} from './CloudVerticalCrossSection';

interface RadarMapViewProps {
  selectedLocation: PresetLocation;
  forecast: OpenMeteoForecast | null;
  forecastLoading: boolean;
  forecastError: string | null;
}

type MapMode = 'osm' | 'satellite';

interface OverlayVisibility {
  low: boolean;
  mid: boolean;
  high: boolean;
  rain: boolean;
}

const TRANSPARENT_TILE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TOPO_URL = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export const RadarMapView: React.FC<RadarMapViewProps> = ({
  selectedLocation,
  forecast,
  forecastLoading,
  forecastError,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const markerRef = useRef<LeafletMarkerInstance | null>(null);
  const baseLayerRef = useRef<LeafletTileLayerInstance | null>(null);
  const radarLayerRef = useRef<LeafletTileLayerInstance | null>(null);
  const lastRadarUrlRef = useRef<string>('');
  const mapModeRef = useRef<MapMode>('satellite');

  const [mapMode, setMapMode] = useState<MapMode>('satellite');
  const [overlays, setOverlays] = useState<OverlayVisibility>({
    low: true,
    mid: true,
    high: true,
    rain: true,
  });

  const [radarData, setRadarData] = useState<RainViewerData | null>(null);
  const [radarLoading, setRadarLoading] = useState<boolean>(true);
  const [radarNotice, setRadarNotice] = useState<string | null>(null);
  const [basemapNotice, setBasemapNotice] = useState<string | null>(null);
  const [basemapSource, setBasemapSource] = useState<'osm' | 'opentopomap' | 'esri'>('esri');
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  mapModeRef.current = mapMode;

  const loadRadar = useCallback(async () => {
    setRadarLoading(true);
    setRadarNotice(null);
    try {
      const data = await fetchRainViewerRadar();
      setRadarData(data);
      if (data.past.length === 0) {
        setRadarNotice('No hay datos de radar disponibles en este momento.');
        setFrameIndex(0);
        setIsPlaying(false);
      } else {
        setFrameIndex(data.past.length - 1);
        setIsPlaying(data.past.length > 1);
      }
    } catch {
      setRadarData(null);
      setIsPlaying(false);
      setRadarNotice('No hay datos de radar disponibles en este momento.');
    } finally {
      setRadarLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRadar();
  }, [loadRadar]);

  // Initialize Leaflet map once with persistent baseLayer
  useEffect(() => {
    const L = window.L;
    const container = mapContainerRef.current;
    if (!L || !container || mapRef.current) return;

    const initialZoom =
      mapModeRef.current === 'satellite'
        ? Math.max(selectedLocation.defaultZoom, 12)
        : selectedLocation.defaultZoom;

    const map = L.map(container, {
      center: [selectedLocation.lat, selectedLocation.lon],
      zoom: initialZoom,
      zoomControl: true,
      attributionControl: true,
      minZoom: 3,
      maxZoom: 18,
    });

    let tileErrorCount = 0;
    let switchedOsmToTopo = false;

    const initialUrl = mapModeRef.current === 'satellite' ? ESRI_SATELLITE_URL : OSM_URL;
    const baseLayer = L.tileLayer(initialUrl, {
      attribution: '&copy; Esri World Imagery · &copy; OpenStreetMap',
      subdomains: 'abc',
      maxZoom: 18,
      zIndex: 1,
      className: 'osm-dark-basemap',
      errorTileUrl: TRANSPARENT_TILE,
    });

    baseLayer.on('tileerror', () => {
      if (mapModeRef.current !== 'osm') return;
      tileErrorCount += 1;
      if (tileErrorCount >= 4 && !switchedOsmToTopo) {
        switchedOsmToTopo = true;
        baseLayer.setUrl(TOPO_URL);
        setBasemapSource('opentopomap');
        setBasemapNotice('Mapa base OSM demorado; mostrando respaldo OpenTopoMap.');
      }
    });

    baseLayer.on('load', () => {
      tileErrorCount = 0;
    });

    baseLayer.addTo(map);
    baseLayerRef.current = baseLayer;

    const markerIcon = L.divIcon({
      className: '',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      html: `<div style="width:24px;height:24px;border-radius:9999px;border:2px solid #67E8F9;background:rgba(6,182,212,0.22);box-shadow:0 0 0 2px rgba(7,9,14,0.85);display:flex;align-items:center;justify-content:center;"><span style="width:6px;height:6px;border-radius:9999px;background:#67E8F9;display:block;"></span></div>`,
    });

    const marker = L.marker([selectedLocation.lat, selectedLocation.lon], {
      icon: markerIcon,
      zIndexOffset: 500,
    })
      .addTo(map)
      .bindTooltip(selectedLocation.shortName, {
        permanent: true,
        direction: 'bottom',
        offset: [0, 12],
        className: 'meteo-map-tooltip',
      })
      .bindPopup(
        `${selectedLocation.name} (${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lon.toFixed(4)})`,
      );

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({pan: false});
      }
    }, 150);

    const ro = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({pan: false});
      }
    });
    ro.observe(container);

    return () => {
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      if (radarLayerRef.current) {
        radarLayerRef.current.off();
        radarLayerRef.current = null;
      }
      if (baseLayerRef.current) {
        baseLayerRef.current.off();
        baseLayerRef.current = null;
      }
      lastRadarUrlRef.current = '';
      map.stop();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between Esri World Imagery Satellite Mode and OSM Dark Mode cleanly via setUrl()
  useEffect(() => {
    if (!baseLayerRef.current || !mapRef.current) return;
    setBasemapNotice(null);
    if (mapMode === 'satellite') {
      baseLayerRef.current.setUrl(ESRI_SATELLITE_URL);
      setBasemapSource('esri');
    } else {
      baseLayerRef.current.setUrl(OSM_URL);
      setBasemapSource('osm');
    }
  }, [mapMode]);

  const recenterMap = useCallback(() => {
    if (!mapRef.current) return;
    const targetZoom =
      mapModeRef.current === 'satellite'
        ? Math.max(selectedLocation.defaultZoom, 12)
        : selectedLocation.defaultZoom;
    mapRef.current.stop();
    mapRef.current.setView([selectedLocation.lat, selectedLocation.lon], targetZoom, {
      animate: false,
    });
    if (markerRef.current) {
      markerRef.current.setLatLng([selectedLocation.lat, selectedLocation.lon]);
      markerRef.current.setTooltipContent(selectedLocation.shortName);
      markerRef.current.bindPopup(
        `${selectedLocation.name} (${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lon.toFixed(4)})`,
      );
    }
  }, [selectedLocation]);

  // Re-center map & marker when selected location changes (preserve user pan/zoom across mode toggles)
  useEffect(() => {
    recenterMap();
  }, [recenterMap]);

  // Update persistent RainViewer radar layer via setUrl() and toggle opacity via overlays.rain
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    if (!L || !map) return;

    const frame = radarData?.past[frameIndex];
    if (!radarData || !frame) {
      if (radarLayerRef.current) {
        radarLayerRef.current.setOpacity(0);
      }
      return;
    }

    const targetOpacity = overlays.rain ? 0.78 : 0;
    const tileUrl = `${radarData.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;

    if (!radarLayerRef.current) {
      let frameTileErrors = 0;
      let frameTileSuccess = false;

      const radarLayer = L.tileLayer(tileUrl, {
        opacity: targetOpacity,
        maxZoom: 18,
        maxNativeZoom: 7,
        zIndex: 25,
        errorTileUrl: TRANSPARENT_TILE,
      });

      radarLayer.on('tileload', () => {
        frameTileSuccess = true;
        setRadarNotice((prev) =>
          prev === 'Algunos cuadros de radar demoran o no están disponibles.' ? null : prev,
        );
      });

      radarLayer.on('tileerror', () => {
        frameTileErrors += 1;
        if (frameTileErrors >= 6 && !frameTileSuccess) {
          setRadarNotice('Algunos cuadros de radar demoran o no están disponibles.');
        }
      });

      radarLayer.on('load', () => {
        frameTileErrors = 0;
        frameTileSuccess = false;
      });

      radarLayer.addTo(map);
      radarLayer.setZIndex(25);
      radarLayerRef.current = radarLayer;
      lastRadarUrlRef.current = tileUrl;
    } else {
      radarLayerRef.current.setOpacity(targetOpacity);
      if (lastRadarUrlRef.current !== tileUrl) {
        lastRadarUrlRef.current = tileUrl;
        radarLayerRef.current.setUrl(tileUrl);
      }
    }
  }, [radarData, frameIndex, overlays.rain]);

  // Radar playback loop
  useEffect(() => {
    if (!isPlaying || !overlays.rain || !radarData || radarData.past.length <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % radarData.past.length);
    }, 750);
    return () => window.clearInterval(timer);
  }, [isPlaying, overlays.rain, radarData]);

  const activeFrame = radarData?.past[frameIndex] ?? null;
  const totalFrames = radarData?.past.length ?? 0;

  const formattedRadarTime = activeFrame
    ? new Date(activeFrame.time * 1000).toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '--:--';

  const current = forecast?.current;
  const lowPct = Math.round(current?.cloud_cover_low ?? 0);
  const midPct = Math.round(current?.cloud_cover_mid ?? 0);
  const highPct = Math.round(current?.cloud_cover_high ?? 0);
  const currentPrecip = current?.precipitation ?? 0;

  const activeCount = [overlays.low, overlays.mid, overlays.high, overlays.rain].filter(Boolean).length;
  const anyOverlayActive = activeCount > 0;

  const toggleOverlay = (key: keyof OverlayVisibility) => {
    setOverlays((prev) => ({...prev, [key]: !prev[key]}));
  };

  const toggleAllOverlays = (enable: boolean) => {
    setOverlays({low: enable, mid: enable, high: enable, rain: enable});
  };

  const windLevels = current
    ? [
        {
          label: 'Superficie',
          altitude: '10 m',
          speed: current.wind_speed_10m,
          dir: current.wind_direction_10m,
          note: 'Brisa local en tierra',
        },
        {
          label: 'Altura Baja',
          altitude: '80 m',
          speed: current.wind_speed_80m,
          dir: current.wind_direction_80m,
          note: 'Capa límite / nubes bajas',
        },
        {
          label: 'Altura Media',
          altitude: '180 m',
          speed: current.wind_speed_180m,
          dir: current.wind_direction_180m,
          note: 'Desplazamiento nuboso inicial',
        },
      ]
    : [];

  const layerControls: Array<{
    key: keyof OverlayVisibility;
    label: string;
    altitude: string;
    metric: string;
    accentColor: string;
  }> = [
    {
      key: 'low',
      label: 'Nubes Bajas',
      altitude: '0–2 km',
      metric: `${lowPct}%`,
      accentColor: '#2DD4BF',
    },
    {
      key: 'mid',
      label: 'Nubes Medias',
      altitude: '2–6 km',
      metric: `${midPct}%`,
      accentColor: '#818CF8',
    },
    {
      key: 'high',
      label: 'Nubes Altas',
      altitude: '6–12+ km',
      metric: `${highPct}%`,
      accentColor: '#38BDF8',
    },
    {
      key: 'rain',
      label: 'Radar / Lluvia',
      altitude: 'Precip.',
      metric: currentPrecip > 0 ? `${currentPrecip.toFixed(1)} mm` : 'Vivo',
      accentColor: '#F59E0B',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-100 tracking-tight">
            Mapa Satelital Local, Capas y Radar
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {selectedLocation.name} · {selectedLocation.lat.toFixed(2)}, {selectedLocation.lon.toFixed(2)} ·{' '}
            {basemapSource === 'esri'
              ? 'Satélite Esri World Imagery'
              : basemapSource === 'osm'
                ? 'OpenStreetMap Oscuro'
                : 'OpenTopoMap'}
          </p>
        </div>
      </div>

      {/* Mode Switch + Individual Removable Layer Switches (100% In-App) */}
      <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Map Mode Segmented Switch */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-slate-800">
            <button
              type="button"
              onClick={() => setMapMode('satellite')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                mapMode === 'satellite'
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Vista Satelital</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('osm')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                mapMode === 'osm'
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mapa Oscuro</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={recenterMap}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>Centrar punto</span>
            </button>

            <button
              type="button"
              onClick={() => toggleAllOverlays(!anyOverlayActive)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-cyan-300 hover:text-cyan-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {anyOverlayActive ? 'Solo imagen limpia (quitar capas)' : 'Activar todas las capas'}
            </button>
          </div>
        </div>

        {/* Individual On/Off Switches for Cloud Strata & Rain Radar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
          {layerControls.map((ctrl) => {
            const active = overlays[ctrl.key];
            return (
              <button
                key={ctrl.key}
                type="button"
                role="switch"
                aria-checked={active}
                onClick={() => toggleOverlay(ctrl.key)}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#121B2D] border-slate-700 text-slate-100'
                    : 'bg-[#07090E] border-slate-800/70 text-slate-500 hover:text-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 transition-opacity"
                      style={{
                        backgroundColor: ctrl.accentColor,
                        opacity: active ? 1 : 0.25,
                      }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold truncate">{ctrl.label}</span>
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                    {ctrl.altitude} · {ctrl.metric}
                  </div>
                </div>

                {/* Tactile Visual Toggle Switch Track */}
                <span
                  aria-hidden="true"
                  className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    active ? 'bg-cyan-500 justify-end' : 'bg-slate-800 justify-start'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-slate-950 shadow-sm block" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Map + Wind Vector Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 rounded-2xl bg-[#0F141F] border border-slate-800 overflow-hidden">
          <div
            className={`relative w-full h-[360px] sm:h-[460px] lg:h-[560px] xl:h-[620px] bg-[#07090E] ${
              mapMode === 'osm' ? 'map-mode-osm' : ''
            }`}
          >
            {!window.L ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2">
                <AlertTriangle className="w-7 h-7 text-amber-400" />
                <p className="text-sm font-medium text-slate-200">
                  No se pudo cargar Leaflet.js desde el CDN
                </p>
                <p className="text-xs text-slate-400">
                  Verificá la conexión a internet para inicializar el mapa interactivo.
                </p>
              </div>
            ) : (
              <div ref={mapContainerRef} className="w-full h-full z-0" />
            )}

            {/* Dynamic Canvas Cloud Strata Overlay (Low / Mid / High) driven by Open-Meteo */}
            <CloudOverlayCanvas
              showLow={overlays.low}
              showMid={overlays.mid}
              showHigh={overlays.high}
              lowPct={lowPct}
              midPct={midPct}
              highPct={highPct}
              lowWindDirDeg={current?.wind_direction_80m ?? 0}
              highWindDirDeg={current?.wind_direction_180m ?? 0}
            />

            {/* Top-Right HUD */}
            <div className="pointer-events-none absolute top-3 right-3 z-10 px-3 py-1.5 rounded-xl bg-[#07090E]/90 backdrop-blur-sm border border-slate-800 text-xs flex items-center gap-2">
              {overlays.rain ? (
                <>
                  <span className="text-slate-400">Radar:</span>
                  <span className="font-mono-tabular font-semibold text-cyan-300">
                    {formattedRadarTime} hs
                  </span>
                  {totalFrames > 0 && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        {frameIndex + 1}/{totalFrames}
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-slate-300 font-medium">
                  {anyOverlayActive
                    ? `${activeCount} ${activeCount === 1 ? 'capa activa' : 'capas activas'}`
                    : 'Satélite limpio (0 capas)'}
                </span>
              )}
            </div>

            {/* Discreet Radar / Basemap Notice */}
            {((overlays.rain && radarNotice) || basemapNotice) && (
              <div className="pointer-events-none absolute top-14 right-3 left-14 sm:left-auto z-10 max-w-xs px-2.5 py-1.5 rounded-lg bg-[#07090E]/90 backdrop-blur-sm border border-amber-800/60 text-amber-200 text-[11px] leading-snug">
                {(overlays.rain ? radarNotice : null) ?? basemapNotice}
              </div>
            )}

            {/* Reflectivity Legend when Rain layer is visible */}
            {overlays.rain && (
              <div className="pointer-events-none absolute bottom-3 left-3 z-10 px-2.5 py-1.5 rounded-xl bg-[#07090E]/90 backdrop-blur-sm border border-slate-800 text-[11px] flex items-center gap-2">
                <span className="text-slate-400">Lluvia:</span>
                <span className="flex items-center gap-1 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Débil
                </span>
                <span className="flex items-center gap-1 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Mod.
                </span>
                <span className="flex items-center gap-1 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Fuerte
                </span>
                <span className="flex items-center gap-1 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> Intensa
                </span>
              </div>
            )}
          </div>

          {/* Radar Controls */}
          <div className="p-3.5 border-t border-slate-800 space-y-2.5">
            {radarNotice && !radarData && overlays.rain && (
              <div className="px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-800/60 text-amber-200 text-xs flex items-center justify-between gap-2">
                <span>{radarNotice}</span>
                <button
                  type="button"
                  onClick={loadRadar}
                  className="underline font-semibold shrink-0 cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (!overlays.rain) toggleOverlay('rain');
                  setIsPlaying((p) => !p);
                }}
                disabled={totalFrames <= 1}
                className="min-h-[44px] px-3.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-cyan-400 active:scale-[0.97] transition-all disabled:opacity-40 shrink-0 cursor-pointer"
              >
                {isPlaying && overlays.rain ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying && overlays.rain ? 'Pausa' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  if (!overlays.rain) toggleOverlay('rain');
                  setFrameIndex((i) => (totalFrames > 0 ? (i - 1 + totalFrames) % totalFrames : 0));
                }}
                disabled={totalFrames <= 1}
                aria-label="Barrido anterior"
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
                  aria-label="Deslizador temporal del radar"
                  onChange={(e) => {
                    setIsPlaying(false);
                    if (!overlays.rain) toggleOverlay('rain');
                    setFrameIndex(Number(e.target.value));
                  }}
                  className="meteo-slider"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  if (!overlays.rain) toggleOverlay('rain');
                  setFrameIndex((i) => (totalFrames > 0 ? (i + 1) % totalFrames : 0));
                }}
                disabled={totalFrames <= 1}
                aria-label="Barrido siguiente"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-800 disabled:opacity-40 shrink-0 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={loadRadar}
                disabled={radarLoading}
                aria-label="Actualizar radar"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-800 disabled:opacity-40 shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 text-cyan-400 ${radarLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Wind Speed & Direction + Local Cloud Coverage Summary */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                <Wind className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                <span>Vectores de Viento y Deriva</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Superficie y altura para anticipar desplazamiento nuboso en {selectedLocation.shortName}
              </p>
            </div>

            {forecastLoading && !current ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Consultando perfil de viento en Open-Meteo…
              </div>
            ) : forecastError && !current ? (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/60 text-xs text-rose-200">
                {forecastError}
              </div>
            ) : (
              <div className="space-y-2.5">
                {windLevels.map((lvl) => {
                  const originCardinal = degreesToCardinal(lvl.dir);
                  const driftDeg = (lvl.dir + 180) % 360;
                  const driftCardinal = degreesToCardinal(driftDeg);

                  return (
                    <div
                      key={lvl.altitude}
                      className="p-3 rounded-xl bg-[#0A0E17] border border-slate-800/90 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-100">{lvl.label}</span>
                          <span className="font-mono-tabular text-[11px] text-cyan-300">
                            {lvl.altitude}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Desde <strong className="text-slate-200">{originCardinal}</strong> ({Math.round(lvl.dir)}°) · Empuja al{' '}
                          <strong className="text-cyan-300">{driftCardinal}</strong>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{lvl.note}</p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-mono-tabular text-lg font-bold text-slate-100 leading-none">
                            {Math.round(lvl.speed)}
                          </div>
                          <div className="font-mono-tabular text-[10px] text-slate-400 mt-0.5">
                            km/h
                          </div>
                        </div>

                        <div
                          className="w-11 h-11 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center"
                          title={`Desplazamiento hacia ${driftCardinal} (${Math.round(driftDeg)}°)`}
                        >
                          <Navigation
                            className="w-5 h-5 text-cyan-400 transition-transform duration-300"
                            style={{transform: `rotate(${driftDeg}deg)`}}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-400">
                  <Compass className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>La flecha indica hacia dónde se desplazan las bandas nubosas.</span>
                </div>
              </div>
            )}
          </div>

          {/* Local Current Sky Snapshot */}
          {current && (
            <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {currentPrecip > 0 ? (
                  <CloudRain className="w-5 h-5 text-cyan-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Cloud className="w-5 h-5 text-slate-300 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    Nubosidad Total Actual
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Bajas {lowPct}% · Medias {midPct}% · Altas {highPct}%
                  </div>
                </div>
              </div>
              <span className="font-mono-tabular text-lg font-bold text-cyan-300 shrink-0">
                {Math.round(current.cloud_cover)}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* In-App Vertical 0-14 km Cloud Altitude Cross-Section over User Coordinates */}
      <CloudVerticalCrossSection
        selectedLocation={selectedLocation}
        forecast={forecast}
        loading={forecastLoading}
      />
    </div>
  );
};
