import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Gauge,
  Moon,
  RefreshCw,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import {
  classifyCape,
  degreesToCardinal,
  describeWmoCode,
} from '../constants/locations';
import {OpenMeteoForecast, PresetLocation} from '../types/weather';

interface ForecastViewProps {
  selectedLocation: PresetLocation;
  forecast: OpenMeteoForecast | null;
  loading: boolean;
  error: string | null;
  warning: string | null;
  onRefresh: () => void;
}

function WeatherStateIcon({
  category,
  isNight = false,
  className,
}: {
  category: string;
  isNight?: boolean;
  className?: string;
}) {
  switch (category) {
    case 'clear':
      return isNight ? (
        <Moon className={`${className} text-indigo-300`} aria-hidden="true" />
      ) : (
        <Sun className={`${className} text-amber-400`} aria-hidden="true" />
      );
    case 'partly':
      return isNight ? (
        <CloudMoon className={`${className} text-slate-300`} aria-hidden="true" />
      ) : (
        <CloudSun className={`${className} text-amber-300`} aria-hidden="true" />
      );
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={`${className} text-cyan-400`} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={`${className} text-amber-400`} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-sky-200`} aria-hidden="true" />;
    default:
      return <Cloud className={`${className} text-slate-300`} aria-hidden="true" />;
  }
}

function formatDayLabel(isoDate: string, idx: number): {primary: string; secondary: string} {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const shortDate = date.toLocaleDateString('es-AR', {day: '2-digit', month: 'short'});
  if (idx === 0) return {primary: 'Hoy', secondary: shortDate};
  if (idx === 1) return {primary: 'Mañana', secondary: shortDate};
  const weekday = date.toLocaleDateString('es-AR', {weekday: 'short'});
  return {
    primary: weekday.charAt(0).toUpperCase() + weekday.slice(1).replace('.', ''),
    secondary: shortDate,
  };
}

export const ForecastView: React.FC<ForecastViewProps> = ({
  selectedLocation,
  forecast,
  loading,
  error,
  warning,
  onRefresh,
}) => {
  const [selectedHourOffset, setSelectedHourOffset] = useState<number>(0);
  const [expandedDayIdx, setExpandedDayIdx] = useState<number | null>(0);
  const [hourlyHorizon, setHourlyHorizon] = useState<24 | 48>(48);

  // Extract 48-hour slice starting at current local hour
  const nextHours = useMemo(() => {
    if (!forecast?.hourly?.time?.length) return [];
    const currentTimePrefix = forecast.current?.time?.slice(0, 13);
    let startIdx = forecast.hourly.time.findIndex((t) => t.slice(0, 13) === currentTimePrefix);
    if (startIdx < 0) startIdx = 0;

    const dailyWithSun = forecast.daily as OpenMeteoForecast['daily'] & {
      sunrise?: string[];
      sunset?: string[];
    };

    const slice: Array<{
      iso: string;
      hourLabel: string;
      isMidnight: boolean;
      isNight: boolean;
      dayTag: string;
      low: number;
      mid: number;
      high: number;
      pressure: number;
      dewPoint: number;
      cape: number;
      temp: number;
      weatherCode: number;
      precipProb: number;
      precipMm: number;
      windSpeed: number;
    }> = [];

    for (let i = startIdx; i < Math.min(startIdx + 48, forecast.hourly.time.length); i++) {
      const iso = forecast.hourly.time[i];
      const hhmm = iso.slice(11, 16);
      const dayIso = iso.slice(0, 10);
      const [yy, mm, dd] = dayIso.split('-').map(Number);
      const dayTag = new Date(yy, mm - 1, dd).toLocaleDateString('es-AR', {
        weekday: 'short',
        day: 'numeric',
      });

      const dayIdx = forecast.daily?.time?.indexOf(dayIso) ?? -1;
      const sunriseIso = dayIdx >= 0 ? dailyWithSun?.sunrise?.[dayIdx] : undefined;
      const sunsetIso = dayIdx >= 0 ? dailyWithSun?.sunset?.[dayIdx] : undefined;
      const hourNum = Number(hhmm.slice(0, 2));

      const isNight =
        sunriseIso && sunsetIso
          ? iso < sunriseIso || iso >= sunsetIso
          : hourNum < 6 || hourNum >= 20;

      slice.push({
        iso,
        hourLabel: hhmm,
        isMidnight: hhmm === '00:00',
        isNight,
        dayTag,
        low: forecast.hourly.cloud_cover_low[i] ?? 0,
        mid: forecast.hourly.cloud_cover_mid[i] ?? 0,
        high: forecast.hourly.cloud_cover_high[i] ?? 0,
        pressure: forecast.hourly.surface_pressure[i] ?? 0,
        dewPoint: forecast.hourly.dew_point_2m[i] ?? 0,
        cape: forecast.hourly.cape[i] ?? 0,
        temp: forecast.hourly.temperature_2m[i] ?? 0,
        weatherCode: forecast.hourly.weather_code?.[i] ?? 0,
        precipProb: forecast.hourly.precipitation_probability?.[i] ?? 0,
        precipMm: forecast.hourly.precipitation?.[i] ?? 0,
        windSpeed: forecast.hourly.wind_speed_10m?.[i] ?? 0,
      });
    }
    return slice;
  }, [forecast]);

  const next24Hours = useMemo(() => nextHours.slice(0, 24), [nextHours]);
  const hourlyStrip = useMemo(() => nextHours.slice(0, hourlyHorizon), [nextHours, hourlyHorizon]);
  const activeHour = next24Hours[selectedHourOffset] ?? next24Hours[0] ?? null;

  const todayIso = useMemo(() => {
    if (forecast?.current?.time) return forecast.current.time.slice(0, 10);
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, [forecast]);

  // Locate today's index inside daily arrays (which include past_days=10 and forecast_days=10)
  const dailyForecastDays = useMemo(() => {
    if (!forecast?.daily?.time?.length) return [];
    let startIdx = forecast.daily.time.findIndex((d) => d >= todayIso);
    if (startIdx < 0) startIdx = 0;

    return forecast.daily.time
      .slice(startIdx, startIdx + 7)
      .map((isoDate, offset) => ({
        isoDate,
        origIdx: startIdx + offset,
        offset,
      }));
  }, [forecast, todayIso]);

  const weekTempBounds = useMemo(() => {
    if (!forecast?.daily?.temperature_2m_min?.length || dailyForecastDays.length === 0) {
      return {min: 0, max: 35};
    }
    const mins = dailyForecastDays.map((d) => forecast.daily.temperature_2m_min[d.origIdx] ?? 0);
    const maxs = dailyForecastDays.map((d) => forecast.daily.temperature_2m_max[d.origIdx] ?? 0);
    const min = Math.min(...mins);
    const max = Math.max(...maxs);
    return {min, max: max === min ? min + 1 : max};
  }, [forecast, dailyForecastDays]);

  const currentCape = activeHour?.cape ?? 0;
  const capeStatus = classifyCape(currentCape);

  return (
    <div className="space-y-4">
      {/* Header + Refresh */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-100 tracking-tight">
            Pronóstico por Hora y 7 Días
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {selectedLocation.name} · {selectedLocation.region}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Actualizar pronóstico"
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

      {loading && !forecast ? (
        <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-10 text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-cyan-400 animate-spin mx-auto" />
          <p className="text-sm text-slate-300 font-medium">Consultando Open-Meteo…</p>
          <p className="text-xs text-slate-500">Obteniendo detalle horario, nubosidad y 7 días</p>
        </div>
      ) : error && !forecast ? (
        <div className="rounded-2xl bg-[#0F141F] border border-rose-800/60 p-6 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-100">No se pudo cargar el pronóstico</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[44px] px-4 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : forecast ? (
        <div className="space-y-4">
          {/* Hourly Horizontal Strip (24h / 48h) with Rain Probability */}
          <section className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Pronóstico Hora por Hora · Próximas {hourlyHorizon} h
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Deslizá horizontalmente para ver temperatura y probabilidad de lluvia por hora
                </p>
              </div>

              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-0.5 rounded-lg shrink-0">
                {([24, 48] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHourlyHorizon(h)}
                    className={`min-h-[32px] px-2.5 rounded-md font-mono-tabular text-xs font-medium transition-colors cursor-pointer ${
                      hourlyHorizon === h
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1.5 -mx-1 px-1 snap-x">
              {hourlyStrip.map((h, idx) => {
                const wmo = describeWmoCode(h.weatherCode);
                const isSelected24 = idx < 24 && idx === selectedHourOffset;
                const highRain = h.precipProb >= 40;
                return (
                  <button
                    key={h.iso}
                    type="button"
                    onClick={() => {
                      if (idx < 24) setSelectedHourOffset(idx);
                    }}
                    className={`snap-start min-w-[74px] rounded-xl p-2.5 border flex flex-col items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                      isSelected24
                        ? 'bg-[#121C2D] border-cyan-500/70'
                        : 'bg-[#0A0E17] border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <span className="font-mono-tabular text-[11px] font-medium text-slate-300">
                      {idx === 0 ? 'Ahora' : h.hourLabel}
                    </span>
                    {h.isMidnight && (
                      <span className="text-[10px] text-cyan-300 font-medium leading-none">
                        {h.dayTag}
                      </span>
                    )}
                    <WeatherStateIcon
                      category={wmo.category}
                      isNight={h.isNight}
                      className="w-5 h-5 my-0.5"
                    />
                    <span className="font-mono-tabular text-sm font-bold text-slate-100">
                      {Math.round(h.temp)}°
                    </span>
                    <div
                      className={`flex items-center gap-0.5 font-mono-tabular text-[11px] font-semibold ${
                        highRain ? 'text-cyan-300' : 'text-slate-400'
                      }`}
                    >
                      <Droplets className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                      <span>{Math.round(h.precipProb)}%</span>
                    </div>
                    {h.precipMm > 0 && (
                      <span className="font-mono-tabular text-[10px] text-sky-300 leading-none">
                        {h.precipMm.toFixed(1)}mm
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: 24h Vertical Cloud Profile + Stability Metrics */}
            <div className="lg:col-span-6 space-y-4">
              {/* Key Atmospheric Telemetry Cards */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Gauge className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                    <span>Presión</span>
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-xl sm:text-2xl font-bold text-slate-100">
                    {Math.round(activeHour?.pressure ?? forecast.current.surface_pressure)}
                    <span className="text-xs font-normal text-slate-400 ml-1">hPa</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {selectedHourOffset === 0 ? 'Actual' : `A las ${activeHour?.hourLabel}`}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Droplets className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    <span>Rocío</span>
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-xl sm:text-2xl font-bold text-slate-100">
                    {(activeHour?.dewPoint ?? forecast.current.dew_point_2m).toFixed(1)}
                    <span className="text-xs font-normal text-slate-400 ml-0.5">°C</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-mono-tabular">
                    Temp {(activeHour?.temp ?? forecast.current.temperature_2m).toFixed(1)} °C
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Zap className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>CAPE</span>
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-xl sm:text-2xl font-bold text-slate-100">
                    {Math.round(currentCape)}
                    <span className="text-[11px] font-normal text-slate-400 ml-1">J/kg</span>
                  </div>
                  <p className={`text-[11px] mt-1 font-medium truncate ${capeStatus.toneClass}`}>
                    {capeStatus.label}
                  </p>
                </div>
              </div>

              {/* 24h Vertical Cloud Profile (Low / Mid / High) */}
              <div className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">
                      Perfil Vertical de Nubosidad (Próximas 24h)
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Tocá cualquier hora para inspeccionar cobertura por piso altitudinal
                    </p>
                  </div>
                  {activeHour && (
                    <span className="font-mono-tabular text-xs font-semibold text-cyan-300 shrink-0">
                      {activeHour.hourLabel} hs
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {[
                    {
                      label: 'Altas (>6 km · Cirros / Yunques)',
                      key: 'high' as const,
                      color: '#38BDF8',
                      val: activeHour?.high ?? 0,
                    },
                    {
                      label: 'Medias (2–6 km · Altocúmulos)',
                      key: 'mid' as const,
                      color: '#818CF8',
                      val: activeHour?.mid ?? 0,
                    },
                    {
                      label: 'Bajas (0–2 km · Estratos / Cúmulos)',
                      key: 'low' as const,
                      color: '#2DD4BF',
                      val: activeHour?.low ?? 0,
                    },
                  ].map((tier) => (
                    <div
                      key={tier.key}
                      className="rounded-xl bg-[#0A0E17] border border-slate-800/90 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">{tier.label}</span>
                        <span
                          className="font-mono-tabular font-semibold"
                          style={{color: tier.color}}
                        >
                          {Math.round(tier.val)}%
                        </span>
                      </div>

                      <div className="flex items-end gap-[3px] h-11">
                        {next24Hours.map((h, idx) => {
                          const pct = Math.max(6, Math.min(100, h[tier.key]));
                          const isSelected = idx === selectedHourOffset;
                          return (
                            <button
                              key={`${tier.key}-${h.hourLabel}-${idx}`}
                              type="button"
                              onClick={() => setSelectedHourOffset(idx)}
                              aria-label={`${h.hourLabel} horas: ${Math.round(h[tier.key])}%`}
                              className={`flex-1 min-w-0 h-full flex items-end rounded-sm transition-opacity cursor-pointer ${
                                isSelected ? 'ring-1 ring-white/80 bg-slate-800/60' : 'hover:bg-slate-800/35'
                              }`}
                            >
                              <span
                                className="w-full rounded-t-[2px] transition-all duration-150"
                                style={{
                                  height: `${pct}%`,
                                  backgroundColor: tier.color,
                                  opacity: isSelected ? 1 : h[tier.key] > 0 ? 0.72 : 0.18,
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <div className="flex justify-between font-mono-tabular text-[11px] text-slate-400 px-1">
                    <span>{next24Hours[0]?.hourLabel ?? '--:--'}</span>
                    <span>{next24Hours[6]?.hourLabel ?? '--:--'}</span>
                    <span>{next24Hours[12]?.hourLabel ?? '--:--'}</span>
                    <span>{next24Hours[18]?.hourLabel ?? '--:--'}</span>
                    <span>{next24Hours[23]?.hourLabel ?? '--:--'}</span>
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-800/80">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, next24Hours.length - 1)}
                    value={selectedHourOffset}
                    aria-label="Seleccionar hora en las próximas 24 horas"
                    onChange={(e) => setSelectedHourOffset(Number(e.target.value))}
                    className="meteo-slider"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: 7-Day Touch Forecast Cards */}
            <div className="lg:col-span-6 rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Pronóstico Extendido · 7 Días</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Probabilidad de lluvia, milímetros, rango térmico y viento máximo diario
                </p>
              </div>

              <div className="space-y-2">
                {dailyForecastDays.map(({isoDate, origIdx, offset}) => {
                  const {primary, secondary} = formatDayLabel(isoDate, offset);
                  const wmo = describeWmoCode(forecast.daily.weather_code[origIdx] ?? 0);
                  const tMin = forecast.daily.temperature_2m_min[origIdx] ?? 0;
                  const tMax = forecast.daily.temperature_2m_max[origIdx] ?? 0;
                  const rainMm = forecast.daily.precipitation_sum[origIdx] ?? 0;
                  const rainProb = forecast.daily.precipitation_probability_max[origIdx] ?? 0;
                  const windMax = forecast.daily.wind_speed_10m_max[origIdx] ?? 0;
                  const windDir = forecast.daily.wind_direction_10m_dominant[origIdx] ?? 0;
                  const pressMean = forecast.daily.surface_pressure_mean[origIdx] ?? 0;

                  const span = weekTempBounds.max - weekTempBounds.min;
                  const leftPct = ((tMin - weekTempBounds.min) / span) * 100;
                  const widthPct = Math.max(8, ((tMax - tMin) / span) * 100);
                  const isExpanded = expandedDayIdx === offset;

                  return (
                    <div
                      key={isoDate}
                      className={`rounded-xl border transition-colors ${
                        isExpanded
                          ? 'bg-[#121927] border-cyan-500/50'
                          : 'bg-[#0A0E17] border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedDayIdx(isExpanded ? null : offset)}
                        className="w-full min-h-[64px] px-3.5 py-2.5 flex items-center gap-3 text-left cursor-pointer"
                      >
                        {/* Day & Date */}
                        <div className="w-20 shrink-0">
                          <div className="text-sm font-semibold text-slate-100 leading-tight">
                            {primary}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                            {secondary}
                          </div>
                        </div>

                        {/* Sky Icon + Clear Rain Probability & Volume */}
                        <div className="flex items-center gap-2 w-28 shrink-0">
                          <WeatherStateIcon category={wmo.category} className="w-5 h-5 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 font-mono-tabular text-xs font-semibold text-cyan-300">
                              <Droplets className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{Math.round(rainProb)}%</span>
                            </div>
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              {rainMm.toFixed(1)} mm
                            </div>
                          </div>
                        </div>

                        {/* Thermal Span Bar + Min/Max */}
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <span className="font-mono-tabular text-xs text-slate-400 w-8 text-right shrink-0">
                            {Math.round(tMin)}°
                          </span>
                          <div className="flex-1 h-1.5 rounded-full bg-slate-800 relative overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 rounded-full"
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                background: 'linear-gradient(90deg, #38BDF8 0%, #F59E0B 100%)',
                              }}
                            />
                          </div>
                          <span className="font-mono-tabular text-sm font-semibold text-slate-100 w-8 shrink-0">
                            {Math.round(tMax)}°
                          </span>
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3.5 pb-3 pt-1 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div>
                            <span className="text-slate-400">Estado del cielo</span>
                            <p className="text-slate-100 font-medium mt-0.5">{wmo.label}</p>
                          </div>
                          <div>
                            <span className="text-slate-400">Prob. de lluvia</span>
                            <p className="font-mono-tabular text-cyan-300 font-medium mt-0.5">
                              {Math.round(rainProb)}% ({rainMm.toFixed(1)} mm)
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-400 flex items-center gap-1">
                              <Wind className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                              Viento máx.
                            </span>
                            <p className="font-mono-tabular text-slate-100 font-medium mt-0.5">
                              {Math.round(windMax)} km/h · {degreesToCardinal(windDir)}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-400 flex items-center gap-1">
                              <Gauge className="w-3 h-3 text-slate-400" aria-hidden="true" />
                              Presión media
                            </span>
                            <p className="font-mono-tabular text-slate-100 font-medium mt-0.5">
                              {Math.round(pressMean)} hPa
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
