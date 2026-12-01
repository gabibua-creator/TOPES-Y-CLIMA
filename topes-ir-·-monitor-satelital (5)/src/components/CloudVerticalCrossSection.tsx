import React, {useMemo} from 'react';
import {Cloud, CloudLightning, CloudRain, Layers, MapPin} from 'lucide-react';
import {OpenMeteoForecast, PresetLocation} from '../types/weather';

interface CloudVerticalCrossSectionProps {
  selectedLocation: PresetLocation;
  forecast: OpenMeteoForecast | null;
  loading: boolean;
}

// Map altitude in km (0..14) to SVG Y coordinate (top=20, bottom=302)
function kmToY(km: number): number {
  const topY = 20;
  const botY = 302;
  return botY - (km / 14) * (botY - topY);
}

const CHART_LEFT = 62;
const CHART_WIDTH = 560;

interface StratumClassification {
  highType: string;
  midType: string;
  lowType: string;
  isConvectiveTower: boolean;
}

function classifyCloudStrata(
  lowPct: number,
  midPct: number,
  highPct: number,
  precipMm: number,
  weatherCode: number,
  cape: number,
): StratumClassification {
  const isStormCode = weatherCode >= 95;
  const isConvectiveTower =
    isStormCode ||
    cape >= 700 ||
    (precipMm >= 1.0 && lowPct >= 50 && midPct >= 45 && highPct >= 35);

  let highType = 'Despejado';
  if (highPct >= 8) {
    if (isConvectiveTower && highPct >= 40) {
      highType = 'Yunques / Cirroestratos';
    } else if (highPct >= 58) {
      highType = 'Cirroestratos';
    } else {
      highType = 'Cirros';
    }
  }

  let midType = 'Despejado';
  if (midPct >= 8) {
    if (precipMm >= 0.6 && midPct >= 60) {
      midType = 'Nimboestratos / Altoestratos';
    } else if (midPct >= 55) {
      midType = 'Altoestratos';
    } else {
      midType = 'Altocúmulos';
    }
  }

  let lowType = 'Despejado';
  if (lowPct >= 8 || isConvectiveTower) {
    if (isConvectiveTower) {
      lowType = 'Cumulonimbos';
    } else if (weatherCode === 45 || weatherCode === 48 || (lowPct >= 75 && precipMm < 0.2)) {
      lowType = 'Estratos / Estratocúmulos';
    } else if (precipMm >= 0.2 && lowPct >= 50) {
      lowType = 'Estratocúmulos con lluvia';
    } else {
      lowType = 'Cúmulos';
    }
  }

  return {highType, midType, lowType, isConvectiveTower};
}

export const CloudVerticalCrossSection: React.FC<CloudVerticalCrossSectionProps> = ({
  selectedLocation,
  forecast,
  loading,
}) => {
  const current = forecast?.current;
  const lowPct = Math.round(current?.cloud_cover_low ?? 0);
  const midPct = Math.round(current?.cloud_cover_mid ?? 0);
  const highPct = Math.round(current?.cloud_cover_high ?? 0);
  const totalPct = Math.round(current?.cloud_cover ?? Math.max(lowPct, midPct, highPct));
  const precipMm = current?.precipitation ?? 0;
  const weatherCode = current?.weather_code ?? 0;
  const currentCape = forecast?.hourly?.cape?.[0] ?? 0;

  const strata = useMemo(
    () =>
      classifyCloudStrata(lowPct, midPct, highPct, precipMm, weatherCode, currentCape),
    [lowPct, midPct, highPct, precipMm, weatherCode, currentCape],
  );

  const altitudes = [14, 12, 10, 8, 6, 4, 2, 0];

  const cloudTiers = [
    {
      id: 'high',
      label: 'Nubes Altas',
      predominantType: strata.highType,
      altitudeRange: '6 – 12+ km',
      pct: highPct,
      color: '#38BDF8',
    },
    {
      id: 'mid',
      label: 'Nubes Medias',
      predominantType: strata.midType,
      altitudeRange: '2 – 6 km',
      pct: midPct,
      color: '#818CF8',
    },
    {
      id: 'low',
      label: strata.isConvectiveTower ? 'Bajas y Desarrollo Vertical' : 'Nubes Bajas',
      predominantType: strata.lowType,
      altitudeRange: strata.isConvectiveTower ? '0.8 – 12 km' : '0 – 2 km',
      pct: lowPct,
      color: '#2DD4BF',
    },
  ];

  // Number of cloud banks rendered horizontally (0..6) scaled by Open-Meteo %
  const countFromPct = (pct: number) => (pct < 5 ? 0 : Math.max(1, Math.round((pct / 100) * 6)));
  const highCount = countFromPct(highPct);
  const midCount = countFromPct(midPct);
  const lowCount = countFromPct(lowPct);

  const highSlots = [130, 215, 305, 395, 480, 555];
  const midSlots = [138, 222, 308, 396, 478, 550];
  const lowSlots = [135, 220, 306, 392, 475, 548];

  return (
    <section className="rounded-2xl bg-[#0F141F] border border-slate-800 p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Gráfico Vertical de Altura y Tipo de Nubes (0 – 14 km)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Corte atmosférico actual sobre{' '}
            <strong className="text-slate-200">{selectedLocation.name}</strong> · Cobertura total:{' '}
            <span className="font-mono-tabular text-cyan-300 font-semibold">{totalPct}%</span>
            {precipMm > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular text-sky-300">
                  Precipitación {precipMm.toFixed(1)} mm
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono-tabular shrink-0">
          <MapPin className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          <span>
            {selectedLocation.lat.toFixed(2)}, {selectedLocation.lon.toFixed(2)}
          </span>
          {forecast?.elevation !== undefined && (
            <>
              <span aria-hidden="true">·</span>
              <span>{Math.round(forecast.elevation)} m s.n.m.</span>
            </>
          )}
        </div>
      </div>

      {loading && !current ? (
        <div className="h-64 flex items-center justify-center text-xs text-slate-400">
          Cargando perfil actual de nubosidad desde Open-Meteo…
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Realistic Volumetric Atmospheric Cross-Section SVG (0 to 14 km) */}
          <div className="lg:col-span-8 rounded-xl bg-[#050810] border border-slate-800/90 overflow-hidden">
            <svg
              viewBox="0 0 640 356"
              role="img"
              aria-label={`Corte vertical de nubes de 0 a 14 km sobre ${selectedLocation.shortName}: Altas ${highPct}% (${strata.highType}), Medias ${midPct}% (${strata.midType}), Bajas ${lowPct}% (${strata.lowType})`}
              className="w-full h-auto block"
            >
              <defs>
                {/* Atmospheric sky depth gradient */}
                <linearGradient id="skyDepthGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#03060E" />
                  <stop offset="28%" stopColor="#071022" />
                  <stop offset="68%" stopColor="#0C1B33" />
                  <stop offset="92%" stopColor="#142945" />
                  <stop offset="100%" stopColor="#1A3352" />
                </linearGradient>

                {/* Terrain silhouette gradient */}
                <linearGradient id="terrainGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1E293B" />
                  <stop offset="50%" stopColor="#0F172A" />
                  <stop offset="100%" stopColor="#070B14" />
                </linearGradient>

                {/* Volumetric cloud gradients (lit top -> shadowed base) */}
                <linearGradient id="cirrusVolGrad" x1="0" y1="0" x2="1" y2="0.2">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.06" />
                  <stop offset="35%" stopColor="#E0F2FE" stopOpacity="0.82" />
                  <stop offset="65%" stopColor="#BAE6FD" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.05" />
                </linearGradient>

                <linearGradient id="midVolGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#EEF2FF" stopOpacity="0.96" />
                  <stop offset="48%" stopColor="#A5B4FC" stopOpacity="0.88" />
                  <stop offset="82%" stopColor="#6366F1" stopOpacity="0.82" />
                  <stop offset="100%" stopColor="#312E81" stopOpacity="0.9" />
                </linearGradient>

                <linearGradient id="lowVolGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
                  <stop offset="42%" stopColor="#E2E8F0" stopOpacity="0.94" />
                  <stop offset="76%" stopColor="#94A3B8" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#334155" stopOpacity="0.95" />
                </linearGradient>

                <linearGradient id="cbTowerGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.94" />
                  <stop offset="28%" stopColor="#BAE6FD" stopOpacity="0.88" />
                  <stop offset="65%" stopColor="#64748B" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#1E293B" stopOpacity="0.96" />
                </linearGradient>

                {/* Atmospheric soft Gaussian filters */}
                <filter id="cirrusFilter" x="-15%" y="-30%" width="130%" height="160%">
                  <feGaussianBlur stdDeviation="2.6" />
                </filter>
                <filter id="cloudVolumeFilter" x="-10%" y="-15%" width="120%" height="135%">
                  <feGaussianBlur in="SourceAlpha" stdDeviation="3.2" result="blur" />
                  <feOffset dx="0" dy="3" in="blur" result="shadowOffset" />
                  <feFlood floodColor="#020617" floodOpacity="0.55" result="shadowColor" />
                  <feComposite in="shadowColor" in2="shadowOffset" operator="in" result="dropShadow" />
                  <feMerge>
                    <feMergeNode in="dropShadow" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="softEdge" x="-8%" y="-12%" width="116%" height="124%">
                  <feGaussianBlur stdDeviation="1.4" />
                </filter>
              </defs>

              {/* Sky Backdrop */}
              <rect x="0" y="0" width="640" height="356" fill="url(#skyDepthGrad)" />

              {/* Subtle altitude horizon glow near surface */}
              <rect
                x={CHART_LEFT}
                y={kmToY(2)}
                width={CHART_WIDTH}
                height={kmToY(0) - kmToY(2)}
                fill="#2DD4BF"
                fillOpacity="0.035"
              />
              <rect
                x={CHART_LEFT}
                y={kmToY(6)}
                width={CHART_WIDTH}
                height={kmToY(2) - kmToY(6)}
                fill="#818CF8"
                fillOpacity="0.025"
              />
              <rect
                x={CHART_LEFT}
                y={kmToY(12.5)}
                width={CHART_WIDTH}
                height={kmToY(6) - kmToY(12.5)}
                fill="#38BDF8"
                fillOpacity="0.022"
              />

              {/* Altitude Grid Lines & Labels (0 to 14 km) */}
              {altitudes.map((km) => {
                const y = kmToY(km);
                const isBoundary = km === 2 || km === 6 || km === 12;
                return (
                  <g key={km}>
                    <line
                      x1="58"
                      y1={y}
                      x2="626"
                      y2={y}
                      stroke={isBoundary ? '#334155' : '#1E293B'}
                      strokeWidth={km === 0 ? 1.5 : 1}
                      strokeDasharray={km === 0 ? undefined : isBoundary ? '6 4' : '2 5'}
                    />
                    <text
                      x="52"
                      y={y + 4}
                      textAnchor="end"
                      fill="#94A3B8"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {km} km
                    </text>
                  </g>
                );
              })}

              {/* Tropopause label */}
              <text
                x="620"
                y={kmToY(13.0)}
                textAnchor="end"
                fill="#64748B"
                fontSize="10"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Tropopausa (~12–13 km)
              </text>

              {/* ================= CONVECTIVE CUMULONIMBUS TOWER (when active) ================= */}
              {strata.isConvectiveTower && (
                <g filter="url(#cloudVolumeFilter)" opacity={0.94}>
                  {/* Spreading icy anvil (yunque) at 10.5 - 12.2 km */}
                  <path
                    d={`M210,${kmToY(10.8)} Q290,${kmToY(12.3)} 405,${kmToY(12.1)} Q495,${kmToY(11.8)} 530,${kmToY(10.9)} Q450,${kmToY(10.3)} 345,${kmToY(10.2)} Q255,${kmToY(10.2)} 210,${kmToY(10.8)} Z`}
                    fill="url(#cirrusVolGrad)"
                    filter="url(#cirrusFilter)"
                  />
                  {/* Main convective vertical column 1 km -> 11.4 km */}
                  <path
                    d={`M268,${kmToY(1.0)} C254,${kmToY(2.6)} 264,${kmToY(4.4)} 278,${kmToY(5.6)} C266,${kmToY(7.2)} 276,${kmToY(9.2)} 296,${kmToY(10.4)} C312,${kmToY(11.6)} 368,${kmToY(11.7)} 392,${kmToY(10.3)} C412,${kmToY(9.0)} 416,${kmToY(6.9)} 402,${kmToY(5.4)} C418,${kmToY(3.8)} 414,${kmToY(2.0)} 396,${kmToY(1.0)} Z`}
                    fill="url(#cbTowerGrad)"
                  />
                  {/* Sunlit convective cauliflower lobes */}
                  <ellipse cx="322" cy={kmToY(7.4)} rx="38" ry="22" fill="#F8FAFC" opacity="0.28" filter="url(#softEdge)" />
                  <ellipse cx="356" cy={kmToY(4.8)} rx="44" ry="24" fill="#E2E8F0" opacity="0.24" filter="url(#softEdge)" />
                  {/* Dark flat thunderstorm base */}
                  <path
                    d={`M258,${kmToY(1.0)} Q332,${kmToY(0.85)} 406,${kmToY(1.0)} L395,${kmToY(1.35)} Q332,${kmToY(1.25)} 270,${kmToY(1.35)} Z`}
                    fill="#1E293B"
                    opacity="0.92"
                  />
                  {/* Diagonal heavy rain curtain */}
                  <g stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" opacity="0.72">
                    <line x1="295" y1={kmToY(0.9)} x2="282" y2={kmToY(0.05)} strokeDasharray="4 4" />
                    <line x1="318" y1={kmToY(0.9)} x2="305" y2={kmToY(0.05)} strokeDasharray="5 3" />
                    <line x1="340" y1={kmToY(0.9)} x2="327" y2={kmToY(0.05)} strokeDasharray="4 4" />
                    <line x1="364" y1={kmToY(0.9)} x2="351" y2={kmToY(0.05)} strokeDasharray="5 4" />
                    <line x1="386" y1={kmToY(0.9)} x2="373" y2={kmToY(0.05)} strokeDasharray="4 4" />
                  </g>
                </g>
              )}

              {/* ================= STRATUM 1: HIGH CLOUDS (6 - 12+ km) ================= */}
              {highCount > 0 && (
                <g opacity={Math.max(0.35, Math.min(0.96, 0.3 + (highPct / 100) * 0.66))}>
                  {/* Translucent Cirrostratus veil when coverage >= 55% */}
                  {highPct >= 55 && (
                    <path
                      d={`M68,${kmToY(9.2)} Q220,${kmToY(10.1)} 370,${kmToY(9.4)} T616,${kmToY(9.7)} L616,${kmToY(8.3)} Q420,${kmToY(8.0)} 230,${kmToY(8.7)} T68,${kmToY(8.3)} Z`}
                      fill="url(#cirrusVolGrad)"
                      filter="url(#cirrusFilter)"
                      opacity={0.55}
                    />
                  )}
                  {highSlots.slice(0, highCount).map((cx, i) => {
                    const cy = kmToY(7.9 + (i % 3) * 1.15);
                    return (
                      <g key={`high-${cx}`} filter="url(#cirrusFilter)">
                        {/* Wispy feather streak */}
                        <path
                          d={`M${cx - 64},${cy + 4} Q${cx - 18},${cy - 10} ${cx + 28},${cy - 4} Q${cx + 58},${cy - 1} ${cx + 76},${cy - 13} Q${cx + 42},${cy + 6} ${cx - 8},${cy + 6} Z`}
                          fill="url(#cirrusVolGrad)"
                        />
                        <path
                          d={`M${cx - 44},${cy + 10} Q${cx + 8},${cy + 2} ${cx + 54},${cy + 8}`}
                          stroke="#E0F2FE"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          fill="none"
                          opacity="0.65"
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* ================= STRATUM 2: MID CLOUDS (2 - 6 km) ================= */}
              {midCount > 0 && (
                <g opacity={Math.max(0.4, Math.min(0.96, 0.35 + (midPct / 100) * 0.62))}>
                  {/* Continuous Altostratus / Nimbostratus sheet when coverage >= 60% */}
                  {midPct >= 60 && (
                    <path
                      d={`M68,${kmToY(4.3)} Q200,${kmToY(4.7)} 340,${kmToY(4.4)} T616,${kmToY(4.5)} L616,${kmToY(3.1)} Q430,${kmToY(2.9)} 240,${kmToY(3.2)} T68,${kmToY(3.0)} Z`}
                      fill="url(#midVolGrad)"
                      filter="url(#cloudVolumeFilter)"
                      opacity={0.52}
                    />
                  )}
                  {midSlots.slice(0, midCount).map((cx, i) => {
                    const cy = kmToY(3.2 + (i % 2) * 0.95);
                    return (
                      <g key={`mid-${cx}`} filter="url(#cloudVolumeFilter)">
                        {/* Multi-lobed volumetric altocumulus bank */}
                        <path
                          d={`M${cx - 50},${cy + 11} C${cx - 56},${cy - 3} ${cx - 35},${cy - 13} ${cx - 18},${cy - 9} C${cx - 10},${cy - 23} ${cx + 15},${cy - 24} ${cx + 24},${cy - 10} C${cx + 42},${cy - 14} ${cx + 56},${cy - 3} ${cx + 48},${cy + 11} Z`}
                          fill="url(#midVolGrad)"
                        />
                        {/* Lit upper crest highlight */}
                        <path
                          d={`M${cx - 34},${cy - 6} Q${cx},${cy - 21} ${cx + 32},${cy - 6}`}
                          stroke="#EEF2FF"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          fill="none"
                          opacity="0.48"
                        />
                        {/* Shaded underside */}
                        <ellipse
                          cx={cx}
                          cy={cy + 8}
                          rx="38"
                          ry="3.5"
                          fill="#1E1B4B"
                          opacity="0.38"
                          filter="url(#softEdge)"
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* ================= STRATUM 3: LOW CLOUDS (0 - 2 km) ================= */}
              {lowCount > 0 && (
                <g opacity={Math.max(0.42, Math.min(0.98, 0.36 + (lowPct / 100) * 0.62))}>
                  {/* Stratus / Stratocumulus continuous deck when coverage >= 70% */}
                  {lowPct >= 70 && (
                    <path
                      d={`M68,${kmToY(1.35)} Q180,${kmToY(1.55)} 340,${kmToY(1.38)} T616,${kmToY(1.48)} L616,${kmToY(0.65)} L68,${kmToY(0.65)} Z`}
                      fill="url(#lowVolGrad)"
                      filter="url(#cloudVolumeFilter)"
                      opacity={0.55}
                    />
                  )}
                  {lowSlots.slice(0, lowCount).map((cx, i) => {
                    const cy = kmToY(0.75 + (i % 2) * 0.32);
                    return (
                      <g key={`low-${cx}`} filter="url(#cloudVolumeFilter)">
                        {/* Volumetric flat-based cumulus / stratocumulus */}
                        <path
                          d={`M${cx - 52},${cy + 11} L${cx + 52},${cy + 11} C${cx + 58},${cy + 1} ${cx + 46},${cy - 12} ${cx + 27},${cy - 9} C${cx + 19},${cy - 25} ${cx - 8},${cy - 27} ${cx - 18},${cy - 11} C${cx - 35},${cy - 16} ${cx - 58},${cy - 2} ${cx - 52},${cy + 11} Z`}
                          fill="url(#lowVolGrad)"
                        />
                        {/* Sunlit upper dome highlight */}
                        <ellipse
                          cx={cx + 2}
                          cy={cy - 11}
                          rx="20"
                          ry="8"
                          fill="#FFFFFF"
                          opacity="0.45"
                          filter="url(#softEdge)"
                        />
                        {/* Flat shadowed condensation base */}
                        <rect
                          x={cx - 44}
                          y={cy + 6}
                          width="88"
                          height="5"
                          rx="2.5"
                          fill="#1E293B"
                          opacity="0.52"
                        />
                        {precipMm > 0 && !strata.isConvectiveTower && (
                          <g stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" opacity="0.78">
                            <line x1={cx - 20} y1={cy + 13} x2={cx - 24} y2={kmToY(0.06)} strokeDasharray="3 4" />
                            <line x1={cx} y1={cy + 13} x2={cx - 4} y2={kmToY(0.06)} strokeDasharray="3 4" />
                            <line x1={cx + 20} y1={cy + 13} x2={cx + 16} y2={kmToY(0.06)} strokeDasharray="3 4" />
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>
              )}

              {/* ================= STRATUM LABELS WITH PREDOMINANT CLOUD TYPE ================= */}
              {/* High Label */}
              <g>
                <rect x="68" y={kmToY(11.95)} width="290" height="20" rx="5" fill="#050810" fillOpacity="0.72" />
                <text
                  x="75"
                  y={kmToY(11.95) + 14}
                  fill="#38BDF8"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Altas (6–12+ km) · {highPct}% — {strata.highType}
                </text>
              </g>

              {/* Mid Label */}
              <g>
                <rect x="68" y={kmToY(5.75)} width="290" height="20" rx="5" fill="#050810" fillOpacity="0.72" />
                <text
                  x="75"
                  y={kmToY(5.75) + 14}
                  fill="#A5B4FC"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Medias (2–6 km) · {midPct}% — {strata.midType}
                </text>
              </g>

              {/* Low Label */}
              <g>
                <rect x="68" y={kmToY(1.92)} width="290" height="20" rx="5" fill="#050810" fillOpacity="0.76" />
                <text
                  x="75"
                  y={kmToY(1.92) + 14}
                  fill="#5EEAD4"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Bajas (0–2 km) · {lowPct}% — {strata.lowType}
                </text>
              </g>

              {/* Ground / Location Baseline at 0 km */}
              <path
                d={`M0,${kmToY(0)} L140,${kmToY(0) - 5} L245,${kmToY(0)} L390,${kmToY(0) - 4} L520,${kmToY(0) - 7} L640,${kmToY(0)} L640,356 L0,356 Z`}
                fill="url(#terrainGrad)"
              />
              <line x1="0" y1={kmToY(0)} x2="640" y2={kmToY(0)} stroke="#06B6D4" strokeWidth="1.5" strokeOpacity="0.65" />

              {/* User Location Pin on the Ground */}
              <g transform={`translate(345, ${kmToY(0)})`}>
                <line x1="0" y1="0" x2="0" y2="-276" stroke="#06B6D4" strokeWidth="1" strokeDasharray="3 5" opacity="0.25" />
                <circle cx="0" cy="0" r="6" fill="#06B6D4" stroke="#050810" strokeWidth="2" />
                <text
                  x="0"
                  y="24"
                  textAnchor="middle"
                  fill="#E2E8F0"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  Ubicación: {selectedLocation.shortName}
                </text>
              </g>
            </svg>
          </div>

          {/* Right Side: Numeric Breakdown + Predominant Cloud Type by Stratum */}
          <div className="lg:col-span-4 space-y-2.5">
            {cloudTiers.map((tier) => (
              <div
                key={tier.id}
                className="rounded-xl bg-[#0A0E17] border border-slate-800/90 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {tier.id === 'low' && strata.isConvectiveTower ? (
                        <CloudLightning className="w-3.5 h-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                      ) : tier.id === 'low' && precipMm > 0 ? (
                        <CloudRain className="w-3.5 h-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5 shrink-0" style={{color: tier.color}} aria-hidden="true" />
                      )}
                      <span className="text-xs font-semibold text-slate-100">{tier.label}</span>
                    </div>
                    <p className="text-xs font-medium mt-1" style={{color: tier.color}}>
                      {tier.predominantType}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                      Altitud {tier.altitudeRange}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono-tabular text-lg font-bold" style={{color: tier.color}}>
                      {tier.pct}%
                    </span>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(2, tier.pct)}%`,
                      backgroundColor: tier.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
