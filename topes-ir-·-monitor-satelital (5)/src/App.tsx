import {useCallback, useEffect, useState} from 'react';
import {CalendarDays, History, LocateFixed, Map, Satellite, X} from 'lucide-react';
import {ForecastView} from './components/ForecastView';
import {History20YearsView} from './components/History20YearsView';
import {LocationManagerBar} from './components/LocationManagerBar';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {RadarMapView} from './components/RadarMapView';
import {SatelliteViewer} from './components/SatelliteViewer';
import {
  MAX_FAVORITE_LOCATIONS,
  getLocationById,
  getSavedFavorites,
  getSavedGpsLocation,
  getSavedLocationId,
  saveCustomLocation,
  saveFavorites,
  saveGpsLocation,
  saveLocationId,
} from './constants/locations';
import {detectGpsLocation} from './services/geolocation';
import {fetchOpenMeteoForecast, getCachedForecast} from './services/meteo';
import {AppTab, OpenMeteoForecast, PresetLocation} from './types/weather';

const TABS: Array<{id: AppTab; label: string; icon: typeof Satellite}> = [
  {id: 'satellite', label: 'Satélite Topes', icon: Satellite},
  {id: 'radar', label: 'Mapa y Radar', icon: Map},
  {id: 'forecast', label: 'Pronóstico 7D', icon: CalendarDays},
  {id: 'history', label: 'Histórico 50 Años', icon: History},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('satellite');
  const [favorites, setFavorites] = useState<PresetLocation[]>(() => getSavedFavorites());
  const [gpsLocation, setGpsLocation] = useState<PresetLocation | null>(() => getSavedGpsLocation());
  const [selectedLocation, setSelectedLocation] = useState<PresetLocation>(() =>
    getLocationById(getSavedLocationId()),
  );

  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const [forecast, setForecast] = useState<OpenMeteoForecast | null>(() =>
    getCachedForecast(getLocationById(getSavedLocationId())),
  );
  const [forecastLoading, setForecastLoading] = useState<boolean>(true);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [forecastWarning, setForecastWarning] = useState<string | null>(null);

  const requestGps = useCallback(async (silentOnError = false) => {
    setGpsLoading(true);
    if (!silentOnError) {
      setGpsNotice(null);
    }
    try {
      const detected = await detectGpsLocation(!silentOnError);
      saveGpsLocation(detected);
      saveLocationId('gps-current');
      setGpsLocation(detected);
      setSelectedLocation(detected);
      setGpsNotice(null);
    } catch (err) {
      if (!silentOnError) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo obtener la ubicación GPS.';
        setGpsNotice(`${msg} Usando ubicación seleccionada de respaldo.`);
      }
    } finally {
      setGpsLoading(false);
    }
  }, []);

  // Automatically request GPS permission on initial app load
  useEffect(() => {
    requestGps(true);
  }, [requestGps]);

  const loadForecast = useCallback(async (loc: PresetLocation) => {
    setForecastLoading(true);
    setForecastError(null);
    setForecastWarning(null);
    try {
      const result = await fetchOpenMeteoForecast(loc);
      setForecast(result.data);
      if (result.warning) {
        setForecastWarning(result.warning);
      }
    } catch (err) {
      setForecastError(
        err instanceof Error ? err.message : 'No se pudo obtener el pronóstico meteorológico.',
      );
    } finally {
      setForecastLoading(false);
    }
  }, []);

  useEffect(() => {
    loadForecast(selectedLocation);
  }, [selectedLocation, loadForecast]);

  const handleSelectLocation = (loc: PresetLocation) => {
    saveLocationId(loc.id);
    if (!loc.isGps && !favorites.some((f) => f.id === loc.id)) {
      saveCustomLocation(loc);
    }
    setSelectedLocation(loc);
    setGpsNotice(null);
  };

  const handleSaveFavorite = (loc: PresetLocation, replaceId?: string) => {
    const normalized: PresetLocation = {
      ...loc,
      isGps: false,
      id: loc.id === 'gps-current' ? `fav-${Date.now()}` : loc.id,
    };

    setFavorites((prev) => {
      const exists = prev.some(
        (f) =>
          f.id === normalized.id ||
          (Math.abs(f.lat - normalized.lat) < 0.02 && Math.abs(f.lon - normalized.lon) < 0.02),
      );
      if (exists) return prev;

      let next: PresetLocation[];
      if (replaceId) {
        next = prev.map((item) => (item.id === replaceId ? normalized : item));
      } else if (prev.length < MAX_FAVORITE_LOCATIONS) {
        next = [...prev, normalized];
      } else {
        next = [...prev.slice(0, MAX_FAVORITE_LOCATIONS - 1), normalized];
      }
      saveFavorites(next);
      return next;
    });

    if (selectedLocation.id === loc.id) {
      saveLocationId(normalized.id);
      setSelectedLocation(normalized);
    }
  };

  const handleRemoveFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveFavorites(next);
      return next;
    });
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#07090E] text-slate-100">
      {/* Compact 52px Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-[52px] bg-[#07090E]/92 backdrop-blur-md border-b border-slate-800/90">
        <div className="w-full max-w-none mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt=""
              width={26}
              height={26}
              className="w-[26px] h-[26px] rounded-md shrink-0"
            />
            <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
              Topes IR
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => requestGps(false)}
              disabled={gpsLoading}
              title="Detectar mi ubicación por GPS"
              className="min-h-[36px] max-w-[220px] sm:max-w-[320px] px-2.5 py-1 rounded-lg bg-[#0F141F] border border-slate-800 hover:bg-slate-800 text-xs text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <LocateFixed
                className={`w-3.5 h-3.5 text-cyan-400 shrink-0 ${gpsLoading ? 'animate-pulse' : ''}`}
                aria-hidden="true"
              />
              <span className="truncate">
                {selectedLocation.isGps
                  ? `${selectedLocation.shortName} · ${selectedLocation.lat.toFixed(2)}, ${selectedLocation.lon.toFixed(2)}`
                  : selectedLocation.shortName}
              </span>
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </header>

      <OfflineIndicator />

      {gpsNotice && (
        <div
          role="status"
          className="w-full max-w-none px-3 sm:px-5 lg:px-6 pt-2"
        >
          <div className="px-3 py-2 rounded-xl bg-amber-950/60 border border-amber-800/60 text-amber-200 text-xs flex items-center justify-between gap-2">
            <span>{gpsNotice}</span>
            <button
              type="button"
              onClick={() => setGpsNotice(null)}
              aria-label="Cerrar aviso"
              className="p-1 text-amber-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Main Content */}
      <main className="flex-1 w-full max-w-none px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4 pb-40 md:pb-28 space-y-4">
        {/* Global City Search + 4 Favorite Locations + Dedicated Mi GPS Bar */}
        <LocationManagerBar
          selectedLocation={selectedLocation}
          gpsLocation={gpsLocation}
          gpsLoading={gpsLoading}
          favorites={favorites}
          onRequestGps={() => requestGps(false)}
          onSelectLocation={handleSelectLocation}
          onSaveFavorite={handleSaveFavorite}
          onRemoveFavorite={handleRemoveFavorite}
        />

        {activeTab === 'satellite' && (
          <SatelliteViewer selectedLocation={selectedLocation} />
        )}

        {activeTab === 'radar' && (
          <RadarMapView
            selectedLocation={selectedLocation}
            forecast={forecast}
            forecastLoading={forecastLoading}
            forecastError={forecastError}
          />
        )}

        {activeTab === 'forecast' && (
          <ForecastView
            selectedLocation={selectedLocation}
            forecast={forecast}
            loading={forecastLoading}
            error={forecastError}
            warning={forecastWarning}
            onRefresh={() => loadForecast(selectedLocation)}
          />
        )}

        {activeTab === 'history' && (
          <History20YearsView selectedLocation={selectedLocation} />
        )}

        {/* Attribution Footer */}
        <footer className="mt-8 pt-4 border-t border-slate-800/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Datos provistos por{' '}
            <a
              href="https://www.star.nesdis.noaa.gov/GOES/index.php"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-cyan-400 underline underline-offset-2"
            >
              NOAA/STAR
            </a>
            {' · '}
            <a
              href="https://view.eumetsat.int/"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-cyan-400 underline underline-offset-2"
            >
              EUMETSAT
            </a>
            {' · '}
            <a
              href="https://www.rainviewer.com/"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-cyan-400 underline underline-offset-2"
            >
              RainViewer
            </a>
            {' · '}
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-cyan-400 underline underline-offset-2"
            >
              Open-Meteo
            </a>
            {' · '}
            <a
              href="https://www.openstreetmap.org/"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-cyan-400 underline underline-offset-2"
            >
              OpenStreetMap
            </a>
            {' · '}
            <a
              href="https://www.esri.com/"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-cyan-400 underline underline-offset-2"
            >
              Esri World Imagery
            </a>
          </span>
          <span className="font-mono-tabular">
            Ubicación activa: {selectedLocation.shortName} ({selectedLocation.lat.toFixed(2)},{' '}
            {selectedLocation.lon.toFixed(2)})
          </span>
        </footer>
      </main>

      {/* Fixed Bottom 4-Tab Thumb Navigation Bar (elevated on mobile to clear corner badges, unchanged on PC) */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+60px)] left-2 right-2 rounded-2xl border border-slate-800 shadow-2xl pb-0 md:bottom-0 md:left-0 md:right-0 md:rounded-none md:border-x-0 md:border-b-0 md:shadow-none md:pb-[env(safe-area-inset-bottom,0px)] z-40 bg-[#0A0E17]/95 backdrop-blur-md"
      >
        <div className="w-full max-w-5xl mx-auto grid grid-cols-4 h-[62px] md:h-[64px]">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] px-1 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'text-cyan-400'
                    : 'text-slate-400 hover:text-slate-200 active:text-slate-100'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[10px] sm:text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
