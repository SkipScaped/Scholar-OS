import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Cloud,
  CloudRain,
  CloudSun,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sun,
  Timer,
} from 'lucide-react';
import { getAcademicProfileSummary, getTailoredHubCopy } from '../utils/academicProfile';
import { soundFx } from '../utils/soundFx';
import type { ScholarState } from '../utils/storage';

interface DesktopWidgetsProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  onOpenApp: (appId: string) => void;
}

interface WeatherData {
  city: string;
  tempC: number;
  humidity: number;
  windKmh: number;
  condition: string;
  code: number;
}

function decodeWmoWeather(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Mist / Fog';
  if (code <= 67) return 'Rain Showers';
  if (code <= 77) return 'Snow / Sleet';
  if (code <= 82) return 'Heavy Showers';
  return 'Thunderstorm';
}

export const DesktopWidgets: React.FC<DesktopWidgetsProps> = ({
  state,
  updateState,
  onOpenApp,
}) => {
  // Live clock & built-in desktop countdown timer
  const [now, setNow] = useState(() => new Date());
  const [timerMinutes, setTimerMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Weather widget state
  const [cityQuery, setCityQuery] = useState('Singapore');
  const [editingCity, setEditingCity] = useState(false);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<'loading' | 'ready' | 'offline'>('loading');
  const lastCoordsRef = useRef<{ lat: number; lon: number; label: string }>({
    lat: 1.3521,
    lon: 103.8198,
    label: 'Singapore',
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          soundFx.playPomodoroBell();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const fetchWeatherByCoords = async (lat: number, lon: number, label: string) => {
    lastCoordsRef.current = { lat, lon, label };
    setWeatherStatus('loading');
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
      );
      if (!res.ok) throw new Error('Weather unavailable');
      const data = await res.json();
      const curr = data.current;
      setWeather({
        city: label,
        tempC: Math.round(curr.temperature_2m),
        humidity: Math.round(curr.relative_humidity_2m),
        windKmh: Math.round(curr.wind_speed_10m),
        code: curr.weather_code,
        condition: decodeWmoWeather(curr.weather_code),
      });
      setWeatherStatus('ready');
    } catch {
      setWeatherStatus('offline');
    }
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setWeatherStatus('loading');
    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery.trim())}&count=1`,
      );
      const geoData = await geoRes.json();
      const first = geoData.results?.[0];
      if (!first) {
        setWeatherStatus('offline');
        return;
      }
      setEditingCity(false);
      await fetchWeatherByCoords(first.latitude, first.longitude, `${first.name}, ${first.country_code || ''}`);
    } catch {
      setWeatherStatus('offline');
    }
  };

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      let resolved = false;
      const fallbackTimer = window.setTimeout(() => {
        if (!resolved) {
          resolved = true;
          void fetchWeatherByCoords(1.3521, 103.8198, 'Singapore');
        }
      }, 2500);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (resolved) return;
          resolved = true;
          window.clearTimeout(fallbackTimer);
          void fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude, 'Local Area');
        },
        () => {
          if (resolved) return;
          resolved = true;
          window.clearTimeout(fallbackTimer);
          void fetchWeatherByCoords(1.3521, 103.8198, 'Singapore');
        },
        { timeout: 2200 },
      );
      return () => window.clearTimeout(fallbackTimer);
    }
    void fetchWeatherByCoords(1.3521, 103.8198, 'Singapore');
  }, []);

  const studyingTopics = useMemo(
    () =>
      state.syllabus.filter(
        (t) =>
          state.studyingTopicIds.includes(t.id) &&
          (!state.studyFocusOnly || state.activeSubjects.includes(t.subject)),
      ),
    [state.syllabus, state.studyingTopicIds, state.studyFocusOnly, state.activeSubjects],
  );

  const openStudyTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) => !t.completed && (t.subject === 'General' || state.activeSubjects.includes(t.subject)),
      ),
    [state.tasks, state.activeSubjects],
  );

  const selectTimerPreset = (mins: number) => {
    soundFx.playDockTap();
    setTimerRunning(false);
    setTimerMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const minsStr = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsStr = String(secondsLeft % 60).padStart(2, '0');

  const WeatherIcon =
    !weather ? Cloud : weather.code === 0 ? Sun : weather.code <= 3 ? CloudSun : weather.code >= 51 ? CloudRain : Cloud;

  return (
    <aside aria-label="Desktop widgets" className="space-y-3 w-full">
      {/* 1. Time & Built-in Focus Timer Widget */}
      <div className="liquid-glass-surface rounded-2xl p-4 space-y-3 text-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            </p>
            <p className="text-2xl font-bold font-mono tabular-nums tracking-tight">
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          </div>
          <Timer className="w-4 h-4 text-sky-500 shrink-0 mt-1" />
        </div>

        <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Built-in Timer</span>
            <span className="font-mono text-base font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {minsStr}:{secsStr}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {[5, 25, 50].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectTimerPreset(m)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono cursor-pointer ${
                    timerMinutes === m
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-900/10 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={timerRunning ? 'Pause desktop timer' : 'Start desktop timer'}
                onClick={() => {
                  soundFx.playDockTap();
                  setTimerRunning((r) => !r);
                }}
                className="p-1.5 rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                aria-label="Reset desktop timer"
                onClick={() => selectTimerPreset(timerMinutes)}
                className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-slate-900/20 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Live Weather Widget */}
      <div className="liquid-glass-surface rounded-2xl p-4 space-y-2.5 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setEditingCity((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-500 cursor-pointer truncate"
          >
            <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span className="truncate">{weather?.city || cityQuery}</span>
          </button>
          <button
            type="button"
            aria-label="Refresh weather"
            onClick={() => {
              const { lat, lon, label } = lastCoordsRef.current;
              void fetchWeatherByCoords(lat, lon, label);
            }}
            className="p-1 rounded-md hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>

        {editingCity && (
          <form onSubmit={handleCitySearch} className="flex gap-1.5">
            <input
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="City name..."
              className="flex-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-slate-800 px-2 py-1 text-xs"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-xs font-medium cursor-pointer"
            >
              Set
            </button>
          </form>
        )}

        {weatherStatus === 'loading' && !weather ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading local weather...</p>
        ) : weatherStatus === 'offline' && !weather ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Weather unavailable offline</p>
        ) : weather ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <WeatherIcon className="w-7 h-7 text-amber-500 shrink-0" />
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums">{weather.tempC}°C</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{weather.condition}</p>
              </div>
            </div>
            <div className="text-right text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <p>{weather.humidity}% RH</p>
              <p>{weather.windKmh} km/h</p>
            </div>
          </div>
        ) : null}
      </div>

      {/* 3. Currently Studying Focus Widget */}
      <div className="liquid-glass-surface rounded-2xl p-4 space-y-2.5 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold flex items-center gap-1.5">
            <BookOpenCheck className="w-4 h-4 text-sky-500" />
            Currently Studying
          </span>
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              updateState((prev) => ({ ...prev, studyFocusOnly: !prev.studyFocusOnly }));
            }}
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer ${
              state.studyFocusOnly
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900/10 dark:bg-white/10 text-slate-600 dark:text-slate-300'
            }`}
          >
            {state.studyFocusOnly ? 'Focus ON' : 'All Apps'}
          </button>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
          {getAcademicProfileSummary(state.academicProfile).compactLabel}
        </p>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Active: {state.activeSubjects.join(' · ')}
        </p>

        {studyingTopics.length > 0 ? (
          <div className="space-y-1.5 max-h-36 overflow-auto">
            {studyingTopics.map((t) => (
              <div
                key={t.id}
                className="rounded-lg bg-slate-900/5 dark:bg-white/5 px-2.5 py-1.5 text-xs flex items-center justify-between gap-2"
              >
                <span className="truncate font-medium">{t.code} {t.title}</span>
                <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400 shrink-0">
                  {t.subject === 'Computer Science' ? 'CS' : t.subject}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {getTailoredHubCopy(state.academicProfile).emptySyllabusHint}
          </p>
        )}

        {openStudyTasks.length > 0 && (
          <p className="text-[11px] font-mono text-amber-600 dark:text-amber-300">
            {openStudyTasks.length} active study task{openStudyTasks.length === 1 ? '' : 's'} queued
          </p>
        )}

        <button
          type="button"
          onClick={() => onOpenApp('scholar-hub')}
          className="w-full py-1.5 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-sky-500/20 text-xs font-medium cursor-pointer"
        >
          Manage Current Study Topics
        </button>
      </div>
    </aside>
  );
};
