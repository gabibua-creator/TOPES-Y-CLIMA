import React, {useEffect, useRef, useState} from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {MAX_FAVORITE_LOCATIONS} from '../constants/locations';
import {detectSatelliteRegion} from '../constants/satelliteGeo';
import {searchCitiesOpenMeteo} from '../services/geolocation';
import {PresetLocation} from '../types/weather';

interface LocationManagerBarProps {
  selectedLocation: PresetLocation;
  gpsLocation: PresetLocation | null;
  gpsLoading: boolean;
  favorites: PresetLocation[];
  onRequestGps: () => void;
  onSelectLocation: (loc: PresetLocation) => void;
  onSaveFavorite: (loc: PresetLocation, replaceId?: string) => void;
  onRemoveFavorite: (id: string) => void;
}

export const LocationManagerBar: React.FC<LocationManagerBarProps> = ({
  selectedLocation,
  gpsLocation,
  gpsLoading,
  favorites,
  onRequestGps,
  onSelectLocation,
  onSaveFavorite,
  onRemoveFavorite,
}) => {
  const [query, setQuery] = useState<string>('');
  const [results, setResults] = useState<PresetLocation[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [replacePromptOpen, setReplacePromptOpen] = useState<boolean>(false);

  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // Debounced Open-Meteo city search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const hits = await searchCitiesOpenMeteo(trimmed, controller.signal);
        setResults(hits);
        setDropdownOpen(true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError('No se pudo buscar en este momento.');
          setResults([]);
        }
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Close replace prompt if active city changes or gets saved
  const isCurrentInFavorites = favorites.some(
    (f) =>
      f.id === selectedLocation.id ||
      (Math.abs(f.lat - selectedLocation.lat) < 0.02 &&
        Math.abs(f.lon - selectedLocation.lon) < 0.02),
  );

  useEffect(() => {
    setReplacePromptOpen(false);
  }, [selectedLocation.id, isCurrentInFavorites]);

  const handlePickResult = (city: PresetLocation) => {
    onSelectLocation(city);
    setQuery('');
    setResults([]);
    setDropdownOpen(false);
  };

  const handleSaveCurrent = () => {
    if (favorites.length < MAX_FAVORITE_LOCATIONS) {
      onSaveFavorite(selectedLocation);
    } else {
      setReplacePromptOpen((prev) => !prev);
    }
  };

  return (
    <section
      aria-label="Buscador de ciudades y ubicaciones guardadas"
      className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3 space-y-2.5"
    >
      {/* Row 1: City Search Input + Dedicated Mi GPS Button */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div ref={wrapperRef} className="relative flex-1 min-w-0">
          <div className="relative flex items-center">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onFocus={() => {
                if (results.length > 0 || query.trim().length >= 2) {
                  setDropdownOpen(true);
                }
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim().length >= 2) {
                  setDropdownOpen(true);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDropdownOpen(false);
                }
              }}
              placeholder="Buscar ciudad del mundo (ej: Madrid, Tokio, Ushuaia…)"
              aria-label="Buscar ciudad por nombre"
              className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-xl bg-[#07090E] border border-slate-800 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 transition-colors"
            />
            {searching ? (
              <RefreshCw
                className="w-4 h-4 text-cyan-400 animate-spin absolute right-3"
                aria-hidden="true"
              />
            ) : (
              query.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setDropdownOpen(false);
                  }}
                  aria-label="Limpiar búsqueda"
                  className="p-1 text-slate-400 hover:text-white absolute right-2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )
            )}
          </div>

          {/* Search Suggestions Dropdown */}
          {dropdownOpen && query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-xl bg-[#0B101B] border border-slate-700 shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
              {searching && results.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-slate-400">
                  Buscando ciudades en Open-Meteo…
                </div>
              ) : searchError ? (
                <div className="px-3.5 py-3 text-xs text-rose-300">{searchError}</div>
              ) : results.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-slate-400">
                  No se encontraron ciudades para «{query.trim()}».
                </div>
              ) : (
                <ul role="listbox" aria-label="Sugerencias de ciudades" className="divide-y divide-slate-800/80">
                  {results.map((city) => {
                    const satRegion = detectSatelliteRegion(city.lat, city.lon);
                    return (
                      <li key={city.id}>
                        <button
                          type="button"
                          onClick={() => handlePickResult(city)}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-slate-100 truncate flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                              <span className="truncate">{city.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate pl-5">
                              {city.region}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono-tabular text-[11px] text-slate-300">
                              {city.lat.toFixed(2)}, {city.lon.toFixed(2)}
                            </div>
                            <div className="text-[10px] text-cyan-300">
                              {satRegion === 'europe' ? 'Meteosat Europa' : 'GOES / Global'}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Dedicated Mi GPS Button (Always separate from the 4 saved slots) */}
        <button
          type="button"
          onClick={onRequestGps}
          disabled={gpsLoading}
          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
            selectedLocation.id === 'gps-current'
              ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-semibold'
              : 'bg-[#07090E] border-cyan-500/40 text-cyan-300 hover:bg-slate-800'
          }`}
        >
          <LocateFixed className={`w-4 h-4 shrink-0 ${gpsLoading ? 'animate-pulse' : ''}`} />
          <span>
            {gpsLocation ? `Mi GPS · ${gpsLocation.shortName}` : 'Mi GPS'}
          </span>
        </button>
      </div>

      {/* Row 2: Up to 4 Persistent Favorite Locations + Save Action for Searched City */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
        <span className="text-[11px] text-slate-400 mr-1 whitespace-nowrap">
          Guardadas ({favorites.length}/{MAX_FAVORITE_LOCATIONS}):
        </span>

        {favorites.map((fav) => {
          const isActive =
            selectedLocation.id === fav.id ||
            (!selectedLocation.isGps &&
              Math.abs(selectedLocation.lat - fav.lat) < 0.02 &&
              Math.abs(selectedLocation.lon - fav.lon) < 0.02);

          return (
            <div
              key={fav.id}
              className={`inline-flex items-center rounded-xl border transition-colors shrink-0 ${
                isActive
                  ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                  : 'bg-[#07090E] border-slate-800 text-slate-200 hover:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectLocation(fav)}
                className={`min-h-[36px] pl-3 pr-1.5 py-1 text-xs font-medium cursor-pointer ${
                  isActive ? 'font-semibold text-slate-950' : 'text-slate-200 hover:text-white'
                }`}
              >
                {fav.shortName}
              </button>
              <button
                type="button"
                onClick={() => onRemoveFavorite(fav.id)}
                aria-label={`Eliminar ${fav.shortName} de guardadas`}
                title={`Quitar ${fav.shortName}`}
                className={`min-h-[36px] px-2 flex items-center justify-center rounded-r-xl transition-colors cursor-pointer ${
                  isActive
                    ? 'text-slate-900 hover:bg-cyan-400/70'
                    : 'text-slate-500 hover:text-rose-300 hover:bg-slate-800/70'
                }`}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}

        {favorites.length === 0 && (
          <span className="text-[11px] text-slate-500 italic">
            Sin ciudades guardadas. Buscá una ciudad para fijarla acá.
          </span>
        )}

        {/* Active Searched City Chip + Save / Replace Trigger */}
        {!selectedLocation.isGps && !isCurrentInFavorites && (
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[11px] text-cyan-300 font-medium truncate max-w-[140px]">
              Activa: {selectedLocation.shortName}
            </span>
            <button
              type="button"
              onClick={handleSaveCurrent}
              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {favorites.length < MAX_FAVORITE_LOCATIONS
                  ? 'Guardar en favoritas'
                  : 'Reemplazar guardada (4/4)'}
              </span>
            </button>
          </div>
        )}

        {!selectedLocation.isGps && isCurrentInFavorites && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-500">
            <BookmarkCheck className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            <span>Guardada</span>
          </span>
        )}
      </div>

      {/* Inline Replacement Picker when 4/4 slots are full */}
      {replacePromptOpen && !selectedLocation.isGps && !isCurrentInFavorites && (
        <div className="p-2.5 rounded-xl bg-[#07090E] border border-amber-500/40 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-amber-200 font-medium">
            Elegí cuál reemplazar por <strong>{selectedLocation.shortName}</strong>:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {favorites.map((fav) => (
              <button
                key={fav.id}
                type="button"
                onClick={() => {
                  onSaveFavorite(selectedLocation, fav.id);
                  setReplacePromptOpen(false);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-amber-400 hover:text-amber-200 transition-colors cursor-pointer"
              >
                Reemplazar {fav.shortName}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setReplacePromptOpen(false)}
              className="min-h-[32px] px-2 py-1 text-slate-400 hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
