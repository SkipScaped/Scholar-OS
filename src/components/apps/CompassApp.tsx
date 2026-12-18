import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Compass01Icon,
  Gps01Icon,
  Location01Icon,
  Navigation01Icon,
  RefreshIcon,
  Route01Icon,
} from '@hugeicons/core-free-icons';
import { cn } from '@/src/lib/utils';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';
import {
  applyMagneticDeclination,
  computeBackBearing,
  computeInitialBearing,
  formatDMS,
  formatQuadrantBearing,
  formatThreeFigureBearing,
  haversineDistanceKm,
  headingToCardinal,
  normalizeHeading,
} from '../../utils/utilityAppHelpers';

interface CompassAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
}

interface GpsReading {
  lat: number;
  lng: number;
  altitude: number | null;
  accuracy: number;
  updatedAt: string;
}

interface OrientationWithCompass extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const CARDINAL_SHORTCUTS: Array<{ label: string; deg: number }> = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
];

const MAJOR_LABELS: Array<{ deg: number; text: string; cardinal: boolean }> = [
  { deg: 0, text: 'N', cardinal: true },
  { deg: 45, text: 'NE', cardinal: false },
  { deg: 90, text: 'E', cardinal: true },
  { deg: 135, text: 'SE', cardinal: false },
  { deg: 180, text: 'S', cardinal: true },
  { deg: 225, text: 'SW', cardinal: false },
  { deg: 270, text: 'W', cardinal: true },
  { deg: 315, text: 'NW', cardinal: false },
];

const DEGREE_LABELS = [30, 60, 120, 150, 210, 240, 300, 330];

export const CompassApp: React.FC<CompassAppProps> = ({ state, updateState }) => {
  const [magneticHeading, setMagneticHeading] = useState<number>(0);
  const [liveEnabled, setLiveEnabled] = useState<boolean>(false);
  const [sensorStatus, setSensorStatus] = useState<string>(
    'Manual mode active — drag the dial slider or enable live sensor on supported devices.',
  );
  const [sensorReceived, setSensorReceived] = useState<boolean>(false);

  const [gps, setGps] = useState<GpsReading | null>(null);
  const [gpsBusy, setGpsBusy] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [originLat, setOriginLat] = useState<string>('');
  const [originLng, setOriginLng] = useState<string>('');
  const [targetLat, setTargetLat] = useState<string>('');
  const [targetLng, setTargetLng] = useState<string>('');

  const sensorTimeoutRef = useRef<number | null>(null);

  const declination = Number.isFinite(state.compassDeclination) ? state.compassDeclination : 0;
  const trueHeading = useMemo(
    () => applyMagneticDeclination(magneticHeading, declination),
    [magneticHeading, declination],
  );
  const backBearing = useMemo(() => computeBackBearing(trueHeading), [trueHeading]);
  const cardinal16 = useMemo(() => headingToCardinal(trueHeading, 16), [trueHeading]);
  const threeFig = useMemo(() => formatThreeFigureBearing(trueHeading), [trueHeading]);
  const quadrant = useMemo(() => formatQuadrantBearing(trueHeading), [trueHeading]);
  const backThreeFig = useMemo(() => formatThreeFigureBearing(backBearing), [backBearing]);

  const stopSensor = useCallback(() => {
    setLiveEnabled(false);
    setSensorReceived(false);
    if (sensorTimeoutRef.current !== null) {
      window.clearTimeout(sensorTimeoutRef.current);
      sensorTimeoutRef.current = null;
    }
    setSensorStatus('Manual mode active — drag the dial slider or tap a cardinal bearing.');
  }, []);

  useEffect(() => {
    if (!liveEnabled) return;

    const handleOrientation = (ev: Event) => {
      const e = ev as OrientationWithCompass;
      let next: number | null = null;
      if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
        next = normalizeHeading(e.webkitCompassHeading);
      } else if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        next = normalizeHeading(360 - e.alpha);
      }
      if (next !== null) {
        setSensorReceived(true);
        setMagneticHeading(Math.round(next));
        setSensorStatus('Receiving live device magnetometer orientation.');
        if (sensorTimeoutRef.current !== null) {
          window.clearTimeout(sensorTimeoutRef.current);
          sensorTimeoutRef.current = null;
        }
      }
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    sensorTimeoutRef.current = window.setTimeout(() => {
      setSensorStatus(
        'No magnetometer reading detected (common on desktop browsers). Manual controls remain active.',
      );
    }, 2400);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
      if (sensorTimeoutRef.current !== null) {
        window.clearTimeout(sensorTimeoutRef.current);
        sensorTimeoutRef.current = null;
      }
    };
  }, [liveEnabled]);

  const handleToggleSensor = async () => {
    soundFx.playDockTap();
    if (liveEnabled) {
      stopSensor();
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorStatus('Device orientation sensors are unavailable in this browser.');
      return;
    }
    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const perm = await ctor.requestPermission();
        if (perm !== 'granted') {
          setSensorStatus('Compass sensor permission was declined. Use manual controls below.');
          return;
        }
      } catch {
        setSensorStatus('Unable to request compass sensor permission on this device.');
        return;
      }
    }
    setSensorReceived(false);
    setSensorStatus('Listening for device orientation sensor...');
    setLiveEnabled(true);
  };

  const handleRequestGps = () => {
    soundFx.playDockTap();
    setGpsError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          altitude: pos.coords.altitude,
          accuracy: pos.coords.accuracy,
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
        setGpsBusy(false);
        soundFx.playSuccess();
      },
      (err) => {
        setGpsBusy(false);
        setGpsError(err.message || 'Location permission denied or unavailable.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  };

  const handleUseGpsAsOrigin = () => {
    if (!gps) return;
    soundFx.playDockTap();
    setOriginLat(gps.lat.toFixed(5));
    setOriginLng(gps.lng.toFixed(5));
  };

  const waypointResult = useMemo(() => {
    const oLat = Number.parseFloat(originLat);
    const oLng = Number.parseFloat(originLng);
    const tLat = Number.parseFloat(targetLat);
    const tLng = Number.parseFloat(targetLng);
    if (![oLat, oLng, tLat, tLng].every(Number.isFinite)) return null;
    if (Math.abs(oLat) > 90 || Math.abs(tLat) > 90 || Math.abs(oLng) > 180 || Math.abs(tLng) > 180) {
      return { error: 'Latitude must be -90 to 90 and longitude -180 to 180.' };
    }
    const distanceKm = haversineDistanceKm(oLat, oLng, tLat, tLng);
    const bearingDeg = computeInitialBearing(oLat, oLng, tLat, tLng);
    return {
      distanceKm,
      bearingDeg,
      threeFig: formatThreeFigureBearing(bearingDeg),
      quadrant: formatQuadrantBearing(bearingDeg),
      backThreeFig: formatThreeFigureBearing(computeBackBearing(bearingDeg)),
    };
  }, [originLat, originLng, targetLat, targetLng]);

  const ticks = useMemo(() => {
    const list: Array<{ deg: number; major: boolean; medium: boolean }> = [];
    for (let deg = 0; deg < 360; deg += 5) {
      list.push({
        deg,
        major: deg % 30 === 0,
        medium: deg % 15 === 0 && deg % 30 !== 0,
      });
    }
    return list;
  }, []);

  return (
    <div className="h-full overflow-auto bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100 p-5">
      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Precision Compass Dial */}
        <section className="lg:col-span-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5 flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-400 flex items-center justify-center">
                <HugeiconsIcon icon={Compass01Icon} size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold tracking-tight">Precision Compass</h3>
                <p className="text-[11px] text-slate-400">O Level 3-Figure &amp; True Bearings</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleSensor()}
              aria-pressed={liveEnabled}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition cursor-pointer',
                liveEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/15',
              )}
            >
              <HugeiconsIcon icon={Navigation01Icon} size={14} />
              {liveEnabled ? (sensorReceived ? 'Sensor Live' : 'Listening...') : 'Live Sensor'}
            </button>
          </div>

          {/* Primary Readout */}
          <div className="text-center space-y-0.5">
            <p className="text-4xl font-bold font-mono tracking-tight tabular-nums text-white" data-testid="compass-bearing">
              {threeFig} <span className="text-2xl text-rose-400 font-sans font-semibold">{cardinal16}</span>
            </p>
            <p className="text-xs text-slate-400">
              True Heading · Quadrant <span className="text-slate-200 font-medium">{quadrant}</span>
            </p>
          </div>

          {/* SVG Compass Rose */}
          <div className="relative w-full max-w-[290px] aspect-square flex items-center justify-center">
            <svg viewBox="0 0 300 300" className="w-full h-full select-none" role="img" aria-label={`Compass rose showing ${threeFig} ${cardinal16}`}>
              <defs>
                <radialGradient id="compassFace" cx="50%" cy="45%" r="55%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="82%" stopColor="#0f172a" />
                  <stop offset="100%" stopColor="#020617" />
                </radialGradient>
              </defs>

              {/* Outer bezel */}
              <circle cx="150" cy="150" r="142" fill="url(#compassFace)" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
              <circle cx="150" cy="150" r="134" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

              {/* Fixed top lubber line */}
              <polygon points="150,4 144,18 156,18" fill="#f43f5e" />
              <line x1="150" y1="18" x2="150" y2="34" stroke="#f43f5e" strokeWidth="2.2" strokeLinecap="round" />

              {/* Rotating dial */}
              <g transform={`rotate(${-trueHeading} 150 150)`}>
                {ticks.map((t) => {
                  const rOuter = 132;
                  const rInner = t.major ? 116 : t.medium ? 122 : 126;
                  const isNorth = t.deg === 0;
                  return (
                    <line
                      key={t.deg}
                      x1="150"
                      y1={150 - rOuter}
                      x2="150"
                      y2={150 - rInner}
                      stroke={isNorth ? '#f43f5e' : t.major ? 'rgba(248,250,252,0.85)' : 'rgba(148,163,184,0.45)'}
                      strokeWidth={isNorth ? 2.5 : t.major ? 1.8 : 1}
                      transform={`rotate(${t.deg} 150 150)`}
                    />
                  );
                })}

                {/* Waypoint target marker on bezel when valid */}
                {waypointResult && !('error' in waypointResult) && (
                  <g transform={`rotate(${waypointResult.bearingDeg} 150 150)`}>
                    <polygon points="150,20 144,31 156,31" fill="#38bdf8" />
                  </g>
                )}

                {/* Degree numerals */}
                {DEGREE_LABELS.map((deg) => (
                  <text
                    key={deg}
                    x="150"
                    y="48"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="ui-monospace, monospace"
                    transform={`rotate(${deg} 150 150)`}
                  >
                    {String(deg).padStart(3, '0')}
                  </text>
                ))}

                {/* Cardinal / intercardinal labels */}
                {MAJOR_LABELS.map((item) => (
                  <text
                    key={item.text}
                    x="150"
                    y={item.cardinal ? '69' : '64'}
                    textAnchor="middle"
                    fill={item.text === 'N' ? '#fb7185' : item.cardinal ? '#f8fafc' : '#cbd5e1'}
                    fontSize={item.cardinal ? '17' : '11'}
                    fontWeight={item.cardinal ? '700' : '600'}
                    transform={`rotate(${item.deg} 150 150)`}
                  >
                    {item.text}
                  </text>
                ))}

                {/* Inner rose star */}
                <circle cx="150" cy="150" r="76" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                <polygon points="150,82 160,150 150,140 140,150" fill="#f43f5e" />
                <polygon points="150,218 160,150 150,160 140,150" fill="#64748b" />
                <polygon points="218,150 150,140 160,150 150,160" fill="#cbd5e1" opacity="0.65" />
                <polygon points="82,150 150,140 140,150 150,160" fill="#cbd5e1" opacity="0.65" />
              </g>

              {/* Center crosshair pivot */}
              <circle cx="150" cy="150" r="7" fill="#0f172a" stroke="#f8fafc" strokeWidth="2" />
              <circle cx="150" cy="150" r="2.5" fill="#f43f5e" />
            </svg>
          </div>

          {/* Manual Heading Slider & Quick Cardinals */}
          <div className="w-full space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="compass-heading-slider" className="text-slate-300 font-medium">
                Manual Heading (Magnetic)
              </label>
              <span className="font-mono text-slate-200 tabular-nums">
                {formatThreeFigureBearing(magneticHeading)}
              </span>
            </div>
            <input
              id="compass-heading-slider"
              type="range"
              min={0}
              max={359}
              step={1}
              value={magneticHeading}
              onChange={(e) => {
                if (liveEnabled) stopSensor();
                setMagneticHeading(Number(e.target.value));
              }}
              className="w-full accent-rose-500 cursor-pointer"
            />
            <div className="grid grid-cols-8 gap-1">
              {CARDINAL_SHORTCUTS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    soundFx.playDockTap();
                    if (liveEnabled) stopSensor();
                    setMagneticHeading(c.deg);
                  }}
                  className={cn(
                    'py-1 rounded-md text-[11px] font-semibold transition cursor-pointer',
                    Math.round(magneticHeading) === c.deg
                      ? 'bg-rose-500 text-white'
                      : 'bg-white/8 text-slate-300 hover:bg-white/15',
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 leading-snug text-center">{sensorStatus}</p>
          </div>
        </section>

        {/* Right: Bearings, Declination, GPS, and Waypoint Calculator */}
        <div className="lg:col-span-6 space-y-4">
          {/* Bearing Breakdown */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Bearing Readout
            </h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">3-Figure Bearing</p>
                <p className="text-lg font-mono font-bold tabular-nums mt-0.5">{threeFig}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Back-Bearing (±180°)</p>
                <p className="text-lg font-mono font-bold tabular-nums text-sky-300 mt-0.5" data-testid="compass-back-bearing">
                  {backThreeFig}
                </p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Quadrant Bearing</p>
                <p className="text-sm font-semibold mt-1">{quadrant}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Magnetic vs. True</p>
                <p className="text-sm font-mono tabular-nums mt-1">
                  {formatThreeFigureBearing(magneticHeading)} → {threeFig}
                </p>
              </div>
            </div>

            {/* Declination Offset */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="compass-declination-slider" className="text-slate-300 font-medium">
                  Magnetic Declination (E+ / W−)
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-slate-200">
                    {declination > 0 ? `+${declination}° E` : declination < 0 ? `${declination}° W` : '0°'}
                  </span>
                  {declination !== 0 && (
                    <button
                      type="button"
                      onClick={() => updateState((prev) => ({ ...prev, compassDeclination: 0 }))}
                      className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                id="compass-declination-slider"
                type="range"
                min={-30}
                max={30}
                step={0.5}
                value={declination}
                onChange={(e) =>
                  updateState((prev) => ({ ...prev, compassDeclination: Number(e.target.value) }))
                }
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </section>

          {/* Opt-In GPS Coordinates */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <HugeiconsIcon icon={Gps01Icon} size={14} className="text-sky-400" />
                GPS Coordinates (Opt-In)
              </h4>
              <button
                type="button"
                disabled={gpsBusy}
                onClick={handleRequestGps}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-2.5 py-1 text-[11px] font-medium cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} size={12} className={gpsBusy ? 'animate-spin' : undefined} />
                {gpsBusy ? 'Locating...' : gps ? 'Refresh GPS' : 'Get My Position'}
              </button>
            </div>
            {gpsError && <p className="text-[11px] text-rose-300">{gpsError}</p>}
            {gps ? (
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded-lg bg-slate-900/75 p-2.5 border border-white/10">
                  <p className="text-[10px] text-slate-400 font-sans">Latitude</p>
                  <p className="text-slate-100">{formatDMS(gps.lat, 'lat')}</p>
                  <p className="text-[10px] text-slate-400">{gps.lat.toFixed(5)}°</p>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-2.5 border border-white/10">
                  <p className="text-[10px] text-slate-400 font-sans">Longitude</p>
                  <p className="text-slate-100">{formatDMS(gps.lng, 'lng')}</p>
                  <p className="text-[10px] text-slate-400">{gps.lng.toFixed(5)}°</p>
                </div>
                <p className="col-span-2 text-[10px] text-slate-400 font-sans">
                  Altitude: {gps.altitude !== null ? `${Math.round(gps.altitude)} m` : 'Unavailable'} · Accuracy: ±{Math.round(gps.accuracy)} m · Updated {gps.updatedAt}
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Location stays on this device and is only requested when you click <strong>Get My Position</strong>.
              </p>
            )}
          </section>

          {/* Waypoint Bearing & Haversine Distance */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <HugeiconsIcon icon={Route01Icon} size={14} className="text-emerald-400" />
                Waypoint Bearing &amp; Distance
              </h4>
              {gps && (
                <button
                  type="button"
                  onClick={handleUseGpsAsOrigin}
                  className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline cursor-pointer"
                >
                  <HugeiconsIcon icon={Location01Icon} size={12} />
                  Use GPS as Origin
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Origin Latitude</span>
                <input
                  type="number"
                  step="any"
                  value={originLat}
                  onChange={(e) => setOriginLat(e.target.value)}
                  placeholder="e.g. 51.5074"
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 font-mono text-xs outline-none focus:ring-1 focus:ring-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Origin Longitude</span>
                <input
                  type="number"
                  step="any"
                  value={originLng}
                  onChange={(e) => setOriginLng(e.target.value)}
                  placeholder="e.g. -0.1278"
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 font-mono text-xs outline-none focus:ring-1 focus:ring-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Target Latitude</span>
                <input
                  type="number"
                  step="any"
                  value={targetLat}
                  onChange={(e) => setTargetLat(e.target.value)}
                  placeholder="e.g. 48.8566"
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 font-mono text-xs outline-none focus:ring-1 focus:ring-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Target Longitude</span>
                <input
                  type="number"
                  step="any"
                  value={targetLng}
                  onChange={(e) => setTargetLng(e.target.value)}
                  placeholder="e.g. 2.3522"
                  className="w-full rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1.5 font-mono text-xs outline-none focus:ring-1 focus:ring-sky-400"
                />
              </label>
            </div>

            {waypointResult && 'error' in waypointResult ? (
              <p className="text-[11px] text-rose-300">{waypointResult.error}</p>
            ) : waypointResult ? (
              <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-sky-300">Initial Bearing (Blue Marker)</p>
                  <p className="font-mono font-bold text-sm">
                    {waypointResult.threeFig} · {waypointResult.quadrant}
                  </p>
                  <p className="text-[10px] text-slate-300">Back-bearing: {waypointResult.backThreeFig}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-sky-300">Great-Circle Distance</p>
                  <p className="font-mono font-bold text-sm tabular-nums">
                    {waypointResult.distanceKm < 1
                      ? `${Math.round(waypointResult.distanceKm * 1000)} m`
                      : `${waypointResult.distanceKm.toFixed(1)} km`}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                Enter origin and target coordinates to plot a blue bearing marker on the compass bezel.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
