import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CloudRain,
  Flame,
  History,
  RefreshCw,
  Snowflake,
  Thermometer,
} from 'lucide-react';
import {fetchHistoricalClimate50Years} from '../services/meteo';
import {HistoricalClimateSummary, PresetLocation} from '../types/weather';

interface History20YearsViewProps {
  selectedLocation: PresetLocation;
}

export const History20YearsView: React.FC<History20YearsViewProps> = ({
  selectedLocation,
}) => {
  const [summary, setSummary] = useState<HistoricalClimateSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    setWarning(null);
    try {
      const res = await fetchHistoricalClimate50Years(selectedLocation);
      setSummary(res.data);
      if (res.warning) {
        setWarning(res.warning);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el archivo histórico de Open-Meteo.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedLocation]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const bounds = useMemo(() => {
    if (!summary?.records.length) return {min: 0, max: 35};
    const min = Math.min(...summary.records.map((r) => r.tempMin));
    const max = Math.max(...summary.records.map((r) => r.tempMax));
    return {min, max: max === min ? min + 1 : max};
  }, [summary]);

  return (
    <div className="space-y-4">
      {/* Header + Refresh */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-100 tracking-tight">
            Histórico Climático · Últimos 50 Años
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {selectedLocation.name} · Comparativo para el{' '}
            <span className="text-cyan-300 font-medium">
              {summary?.dateLabel ??
                new Date().toLocaleDateString('es-AR', {day: 'numeric', month: 'long'})}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={loadHistory}
          disabled={loading}
          aria-label="Actualizar histórico 50 años"
          className="min-h-[40px] px-3 rounded-xl bg-[#0F141F] border border-slate-800 text-slate-100 hover:bg-slate-800 flex items-center justify-center gap-1.5 text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Actualizar</span>
        </button>
      </div>

      {warning && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-950/50 border border-amber-800/60 text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span>{warning}</span>
        </div>
      )}

      {loading && !summary ? (
        <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-10 text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-cyan-400 animate-spin mx-auto" />
          <p className="text-sm text-slate-300 font-medium">
            Consultando archivo climático de 50 años…
          </p>
          <p className="text-xs text-slate-500">
            Analizando registros históricos en Open-Meteo Archive
          </p>
        </div>
      ) : error && !summary ? (
        <div className="rounded-2xl bg-[#0F141F] border border-rose-800/60 p-6 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-100">
            No se pudo cargar el histórico climático
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={loadHistory}
            className="min-h-[44px] px-4 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : summary ? (
        <div className="space-y-4">
          {/* Comparative Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Thermometer className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>Promedio Histórico</span>
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">
                {summary.avgMax.toFixed(1)}°
                <span className="text-slate-500 font-normal mx-1">/</span>
                <span className="text-sky-300">{summary.avgMin.toFixed(1)}°</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Máx / Mín media ({summary.yearsAnalyzed} años)</p>
            </div>

            <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Flame className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Récord de Calor</span>
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg sm:text-xl font-bold text-amber-300">
                {summary.recordHot.temp.toFixed(1)} °C
              </div>
              <p className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                Registrado en {summary.recordHot.year}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Snowflake className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>Récord de Frío</span>
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg sm:text-xl font-bold text-sky-300">
                {summary.recordCold.temp.toFixed(1)} °C
              </div>
              <p className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                Registrado en {summary.recordCold.year}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <CloudRain className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>Frecuencia de Lluvia</span>
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">
                {summary.rainyYearsCount}
                <span className="text-xs font-normal text-slate-400 ml-1">
                  de {summary.yearsAnalyzed} años
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Días con precipitación ≥ 0.2 mm
              </p>
            </div>
          </div>

          {/* Year-by-Year Historical List (Most Recent -> Oldest) */}
          <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                  <span>Registro Año por Año ({summary.dateLabel})</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Del año más reciente hacia atrás · Temperaturas extremas y precipitación diaria
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-800/75 border-t border-slate-800/80">
              {summary.records.map((rec) => {
                const span = bounds.max - bounds.min;
                const leftPct = ((rec.tempMin - bounds.min) / span) * 100;
                const widthPct = Math.max(8, ((rec.tempMax - rec.tempMin) / span) * 100);
                const rained = rec.precipitationMm >= 0.2;
                const isHotRecord = rec.year === summary.recordHot.year;
                const isColdRecord = rec.year === summary.recordCold.year;

                return (
                  <div
                    key={rec.year}
                    className="py-2.5 flex items-center gap-3 text-xs sm:text-sm"
                  >
                    {/* Year */}
                    <div className="w-16 shrink-0">
                      <span className="font-mono-tabular font-semibold text-slate-100">
                        {rec.year}
                      </span>
                      {(isHotRecord || isColdRecord) && (
                        <div className="text-[10px] font-medium leading-tight mt-0.5">
                          {isHotRecord && <span className="text-amber-400">Récord máx.</span>}
                          {isHotRecord && isColdRecord && <span className="text-slate-500"> · </span>}
                          {isColdRecord && <span className="text-sky-400">Récord mín.</span>}
                        </div>
                      )}
                    </div>

                    {/* Thermal Range Bar */}
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <span className="font-mono-tabular text-xs text-sky-300 w-10 text-right shrink-0">
                        {rec.tempMin.toFixed(1)}°
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-800/90 relative overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 rounded-full"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            background: 'linear-gradient(90deg, #38BDF8 0%, #F59E0B 100%)',
                          }}
                        />
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-amber-300 w-10 shrink-0">
                        {rec.tempMax.toFixed(1)}°
                      </span>
                    </div>

                    {/* Rain mm */}
                    <div className="w-20 sm:w-24 text-right shrink-0">
                      <span
                        className={`font-mono-tabular text-xs font-medium inline-flex items-center justify-end gap-1 ${
                          rained ? 'text-cyan-300 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {rained && <CloudRain className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        <span>{rec.precipitationMm.toFixed(1)} mm</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
