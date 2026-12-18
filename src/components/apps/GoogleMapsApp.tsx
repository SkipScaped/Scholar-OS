import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  AlertCircleIcon,
  BicycleIcon,
  Bus01Icon,
  Cancel01Icon,
  Car01Icon,
  DirectionRight01Icon,
  Gps01Icon,
  Layers01Icon,
  Location01Icon,
  MapsLocation01Icon,
  RefreshIcon,
  Route01Icon,
  Satellite01Icon,
  Search01Icon,
  WalkingIcon,
} from '@hugeicons/core-free-icons';
import { cn } from '@/src/lib/utils';
import { isSafeHttpUrl } from '../../utils/securityHelpers';
import { soundFx } from '../../utils/soundFx';

type MapTypeOption = 'roadmap' | 'satellite' | 'terrain';
type TravelModeOption = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

interface SelectedPlaceInfo {
  id: string;
  displayName: string;
  formattedAddress: string;
  position: { lat: number; lng: number };
  rating?: number | null;
  userRatingCount?: number | null;
  nationalPhoneNumber?: string | null;
  websiteURI?: string | null;
  googleMapsURI?: string | null;
}

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  travelMode: TravelModeOption;
  originLabel: string;
  destinationLabel: string;
}

interface ActiveRouteQuery {
  origin: string | google.maps.LatLngLiteral;
  destination: string | google.maps.LatLngLiteral;
  originLabel: string;
  destinationLabel: string;
  travelMode: TravelModeOption;
  nonce: number;
}

const DEFAULT_CENTER = { lat: 51.5074, lng: -0.1278 };

const TRAVEL_MODES: Array<{
  id: TravelModeOption;
  label: string;
  icon: React.ComponentProps<typeof HugeiconsIcon>['icon'];
}> = [
  { id: 'DRIVING', label: 'Drive', icon: Car01Icon },
  { id: 'WALKING', label: 'Walk', icon: WalkingIcon },
  { id: 'BICYCLING', label: 'Bike', icon: BicycleIcon },
  { id: 'TRANSIT', label: 'Transit', icon: Bus01Icon },
];

function isQuotaExceededError(err: unknown): boolean {
  const details =
    err instanceof Error
      ? `${err.name} ${err.message} ${String((err as { code?: unknown }).code ?? '')} ${String((err as { status?: unknown }).status ?? '')}`
      : String(err ?? '');
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|\b429\b/i.test(details);
}

function notifyQuotaIfNeeded(err: unknown): void {
  if (typeof window !== 'undefined' && isQuotaExceededError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function formatDuration(durationMillis: number): string {
  const totalMins = Math.max(1, Math.round(durationMillis / 60_000));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins} min`;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

function serializeEndpoint(val: string | google.maps.LatLngLiteral): string {
  if (typeof val === 'string') return val.trim();
  return `${val.lat.toFixed(5)},${val.lng.toFixed(5)}`;
}

const MapsWorkspaceInner: React.FC = () => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [panelTab, setPanelTab] = useState<'explore' | 'directions'>('explore');
  const [mapType, setMapType] = useState<MapTypeOption>('roadmap');

  // Explore / Place Autocomplete (New)
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetryTick, setSearchRetryTick] = useState(0);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlaceInfo | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastSearchKeyRef = useRef<string | null>(null);

  // Opt-in User Geolocation
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  // Directions / Routes API
  const [originInput, setOriginInput] = useState('');
  const [originCoords, setOriginCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [destInput, setDestInput] = useState('');
  const [destCoords, setDestCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [travelMode, setTravelMode] = useState<TravelModeOption>('DRIVING');
  const [activeRouteQuery, setActiveRouteQuery] = useState<ActiveRouteQuery | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);

  const clearPolylines = useCallback(() => {
    for (const line of polylinesRef.current) {
      line.setMap(null);
    }
    polylinesRef.current = [];
  }, []);

  // Cleanup polylines on unmount
  useEffect(() => clearPolylines, [clearPolylines]);

  // Debounced Places (New) autocomplete
  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchText.trim();
    if (trimmed.length < 2) {
      lastSearchKeyRef.current = null;
      setSuggestions([]);
      setSearchError(null);
      setSearchBusy(false);
      return;
    }

    const requestKey = `${trimmed}::${searchRetryTick}`;
    if (lastSearchKeyRef.current === requestKey) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      lastSearchKeyRef.current = requestKey;
      setSearchBusy(true);
      setSearchError(null);

      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const response = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
        });
        if (cancelled) return;
        setSuggestions(response.suggestions ?? []);
      } catch (err) {
        if (cancelled) return;
        // Keep lastSearchKeyRef latched so failed inputs never auto-retry
        notifyQuotaIfNeeded(err);
        setSuggestions([]);
        setSearchError(err instanceof Error ? err.message : 'Unable to fetch place suggestions.');
      } finally {
        if (!cancelled) setSearchBusy(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, searchText, searchRetryTick]);

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    const prediction = suggestion.placePrediction;
    if (!placesLib || !prediction) return;

    soundFx.playDockTap();
    setSearchBusy(true);
    setSearchError(null);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
          'rating',
          'userRatingCount',
          'nationalPhoneNumber',
          'websiteURI',
          'googleMapsURI',
        ],
      });

      const loc = place.location;
      if (!loc) {
        setSearchError('Selected place did not include map coordinates.');
        return;
      }

      const position = { lat: loc.lat(), lng: loc.lng() };
      const label = place.displayName || prediction.text.text;

      setSelectedPlace({
        id: place.id || prediction.placeId || label,
        displayName: label,
        formattedAddress: place.formattedAddress || prediction.text.text,
        position,
        rating: place.rating,
        userRatingCount: place.userRatingCount,
        nationalPhoneNumber: place.nationalPhoneNumber,
        websiteURI: place.websiteURI,
        googleMapsURI: place.googleMapsURI,
      });
      setInfoOpen(true);
      setSuggestions([]);
      setSearchText(label);
      // Latch label so the autocomplete effect doesn't immediately re-query it
      lastSearchKeyRef.current = `${label.trim()}::${searchRetryTick}`;

      if (map) {
        if (place.viewport) {
          map.fitBounds(place.viewport);
        } else {
          map.panTo(position);
          map.setZoom(15);
        }
      }
    } catch (err) {
      notifyQuotaIfNeeded(err);
      setSearchError(err instanceof Error ? err.message : 'Unable to load place details.');
    } finally {
      // Consume and reset autocomplete session token after fetchFields
      sessionTokenRef.current = null;
      setSearchBusy(false);
    }
  };

  // Compute route when user submits a query (or changes travel mode after submitting)
  useEffect(() => {
    if (!activeRouteQuery) {
      clearPolylines();
      lastRouteKeyRef.current = null;
      setRouteSummary(null);
      setRouteError(null);
      setRouteBusy(false);
      return;
    }
    if (!routesLib || !map) return;

    const reqKey = `${serializeEndpoint(activeRouteQuery.origin)}->${serializeEndpoint(activeRouteQuery.destination)}:${activeRouteQuery.travelMode}:${activeRouteQuery.nonce}`;
    if (lastRouteKeyRef.current === reqKey) return;

    let cancelled = false;
    lastRouteKeyRef.current = reqKey;
    clearPolylines();
    setRouteBusy(true);
    setRouteError(null);
    setRouteSummary(null);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: activeRouteQuery.origin,
      destination: activeRouteQuery.destination,
      travelMode: activeRouteQuery.travelMode as google.maps.TravelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };

    routesLib.Route.computeRoutes(request)
      .then((result) => {
        if (cancelled) return;
        const primaryRoute = result.routes?.[0];
        if (!primaryRoute) {
          setRouteError('No route found between those locations for the selected travel mode.');
          return;
        }

        const lines = primaryRoute.createPolylines();
        lines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#2563eb',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = lines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        setRouteSummary({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          travelMode: activeRouteQuery.travelMode,
          originLabel: activeRouteQuery.originLabel,
          destinationLabel: activeRouteQuery.destinationLabel,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        notifyQuotaIfNeeded(err);
        setRouteError(err instanceof Error ? err.message : 'Unable to compute route.');
      })
      .finally(() => {
        if (!cancelled) setRouteBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeRouteQuery, routesLib, map, clearPolylines]);

  const handleRequestMyLocation = (fillAsOrigin = false) => {
    soundFx.playDockTap();
    setLocError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocError('Geolocation is unavailable in this browser.');
      return;
    }
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        setLocBusy(false);
        if (map) {
          map.panTo(coords);
          map.setZoom(14);
        }
        if (fillAsOrigin) {
          setOriginCoords(coords);
          setOriginInput('My Current Location');
        }
      },
      (err) => {
        setLocBusy(false);
        setLocError(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  };

  const handleSubmitDirections = (e: React.FormEvent) => {
    e.preventDefault();
    const oText = originInput.trim();
    const dText = destInput.trim();
    if (!oText || !dText) return;
    soundFx.playDockTap();
    setActiveRouteQuery({
      origin: originCoords && oText === 'My Current Location' ? originCoords : oText,
      destination: destCoords && selectedPlace && dText === selectedPlace.displayName ? destCoords : dText,
      originLabel: oText,
      destinationLabel: dText,
      travelMode,
      nonce: Date.now(),
    });
  };

  const handleClearRoute = () => {
    soundFx.playDockTap();
    setActiveRouteQuery(null);
    setRouteSummary(null);
    setRouteError(null);
    clearPolylines();
  };

  const handleDirectionsToSelected = () => {
    if (!selectedPlace) return;
    soundFx.playDockTap();
    setDestInput(selectedPlace.displayName);
    setDestCoords(selectedPlace.position);
    if (userPos && !originInput.trim()) {
      setOriginInput('My Current Location');
      setOriginCoords(userPos);
    }
    setPanelTab('directions');
    setInfoOpen(false);
  };

  return (
    <div className="h-full w-full flex flex-col md:flex-row overflow-hidden bg-slate-950 text-slate-100">
      {/* Control Rail */}
      <aside className="w-full md:w-80 shrink-0 border-b md:border-b-0 md:border-r border-white/10 bg-slate-900/95 flex flex-col max-h-[46%] md:max-h-none overflow-hidden">
        <div className="p-3 border-b border-white/10 space-y-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center">
              <HugeiconsIcon icon={MapsLocation01Icon} size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold tracking-tight truncate">Google Maps</h3>
              <p className="text-[10px] text-slate-400 truncate">Places &amp; Routes</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setPanelTab('explore');
              }}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md font-medium transition cursor-pointer',
                panelTab === 'explore' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white',
              )}
            >
              <HugeiconsIcon icon={Search01Icon} size={13} />
              Explore
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                setPanelTab('directions');
              }}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md font-medium transition cursor-pointer',
                panelTab === 'directions' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white',
              )}
            >
              <HugeiconsIcon icon={Route01Icon} size={13} />
              Directions
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-3 space-y-3 min-h-0">
          {panelTab === 'explore' ? (
            <>
              <div className="relative">
                <span className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none">
                  <HugeiconsIcon icon={searchBusy ? RefreshIcon : Search01Icon} size={14} className={searchBusy ? 'animate-spin' : undefined} />
                </span>
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search a city, library, or address..."
                  aria-label="Search places on Google Maps"
                  className="w-full rounded-xl border border-white/15 bg-slate-950/90 pl-8 pr-8 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
                {searchText && (
                  <button
                    type="button"
                    aria-label="Clear place search"
                    onClick={() => {
                      setSearchText('');
                      setSuggestions([]);
                      setSearchError(null);
                      lastSearchKeyRef.current = null;
                    }}
                    className="absolute right-2 top-2 p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={14} />
                  </button>
                )}
              </div>

              {searchError && (
                <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px] text-rose-200 space-y-1.5">
                  <p className="flex items-start gap-1.5">
                    <HugeiconsIcon icon={AlertCircleIcon} size={14} className="shrink-0 mt-0.5" />
                    <span>{searchError}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      lastSearchKeyRef.current = null;
                      setSearchRetryTick((n) => n + 1);
                    }}
                    className="rounded-md bg-white/10 hover:bg-white/20 px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {suggestions.length > 0 && (
                <ul className="rounded-xl border border-white/10 bg-slate-950/85 divide-y divide-white/10 overflow-hidden">
                  {suggestions.map((sug, idx) => {
                    const pred = sug.placePrediction;
                    if (!pred) return null;
                    return (
                      <li key={pred.placeId || `${pred.text.text}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => void handleSelectSuggestion(sug)}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-white/10 flex items-start gap-2 transition cursor-pointer"
                        >
                          <HugeiconsIcon icon={Location01Icon} size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                          <span className="leading-snug text-slate-200">{pred.text.text}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {selectedPlace ? (
                <div className="rounded-xl border border-emerald-500/30 bg-slate-950/75 p-3 space-y-2 text-xs">
                  <div className="space-y-0.5">
                    <h4 className="font-bold text-sm text-white leading-snug">{selectedPlace.displayName}</h4>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{selectedPlace.formattedAddress}</p>
                  </div>
                  {typeof selectedPlace.rating === 'number' && (
                    <p className="text-[11px] text-amber-300 font-medium tabular-nums">
                      Rating: {selectedPlace.rating.toFixed(1)}
                      {typeof selectedPlace.userRatingCount === 'number'
                        ? ` (${selectedPlace.userRatingCount.toLocaleString()} reviews)`
                        : ''}
                    </p>
                  )}
                  {selectedPlace.nationalPhoneNumber && (
                    <p className="text-[11px] text-slate-300 font-mono">{selectedPlace.nationalPhoneNumber}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleDirectionsToSelected}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <HugeiconsIcon icon={DirectionRight01Icon} size={13} />
                      Directions here
                    </button>
                    {selectedPlace.googleMapsURI && isSafeHttpUrl(selectedPlace.googleMapsURI) && (
                      <a
                        href={selectedPlace.googleMapsURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] font-medium text-slate-100"
                      >
                        Open in Maps
                      </a>
                    )}
                    {selectedPlace.websiteURI && isSafeHttpUrl(selectedPlace.websiteURI) && (
                      <a
                        href={selectedPlace.websiteURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] font-medium text-slate-100"
                      >
                        Website
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                !searchBusy &&
                suggestions.length === 0 && (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Type any address, school, library, or landmark above to search live Google Maps places and drop a pin.
                  </p>
                )
              )}
            </>
          ) : (
            <form onSubmit={handleSubmitDirections} className="space-y-3 text-xs">
              <div className="grid grid-cols-4 gap-1">
                {TRAVEL_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      setTravelMode(m.id);
                      if (activeRouteQuery) {
                        setActiveRouteQuery({ ...activeRouteQuery, travelMode: m.id, nonce: Date.now() });
                      }
                    }}
                    className={cn(
                      'flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium border transition cursor-pointer',
                      travelMode === m.id
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-950/70 border-white/10 text-slate-300 hover:bg-white/10',
                    )}
                  >
                    <HugeiconsIcon icon={m.icon} size={14} />
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="maps-origin-input" className="text-[10px] uppercase tracking-wider text-slate-400">
                      Origin
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRequestMyLocation(true)}
                      className="text-[10px] text-sky-400 hover:underline cursor-pointer"
                    >
                      Use My Location
                    </button>
                  </div>
                  <input
                    id="maps-origin-input"
                    type="text"
                    value={originInput}
                    onChange={(e) => {
                      setOriginInput(e.target.value);
                      setOriginCoords(null);
                    }}
                    placeholder="Starting point or address"
                    className="w-full rounded-lg border border-white/15 bg-slate-950/90 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500/60"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="maps-dest-input" className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Destination
                  </label>
                  <input
                    id="maps-dest-input"
                    type="text"
                    value={destInput}
                    onChange={(e) => {
                      setDestInput(e.target.value);
                      setDestCoords(null);
                    }}
                    placeholder="Destination address or place"
                    className="w-full rounded-lg border border-white/15 bg-slate-950/90 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500/60"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={routeBusy || !originInput.trim() || !destInput.trim() || !routesLib}
                  className="flex-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white py-2 text-xs font-semibold cursor-pointer"
                >
                  {routeBusy ? 'Calculating...' : 'Get Directions'}
                </button>
                {(routeSummary || activeRouteQuery) && (
                  <button
                    type="button"
                    onClick={handleClearRoute}
                    className="rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-3 py-2 text-xs cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {routeError && (
                <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
                  {routeError}
                </div>
              )}

              {routeSummary && (
                <div className="rounded-xl border border-blue-400/35 bg-blue-500/10 p-3 space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider text-blue-300 font-semibold">
                    {routeSummary.travelMode} Route
                  </p>
                  <div className="flex items-baseline gap-3">
                    <span className="text-lg font-bold text-white tabular-nums">
                      {formatDuration(routeSummary.durationMillis)}
                    </span>
                    <span className="text-xs font-mono text-slate-300 tabular-nums">
                      {formatDistance(routeSummary.distanceMeters)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">From: {routeSummary.originLabel}</p>
                  <p className="text-[11px] text-slate-300 truncate">To: {routeSummary.destinationLabel}</p>
                </div>
              )}
            </form>
          )}

          {locError && <p className="text-[11px] text-amber-300">{locError}</p>}
        </div>
      </aside>

      {/* Interactive Map Canvas */}
      <div className="relative flex-1 min-h-[280px] h-full w-full" data-testid="google-maps-canvas">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={DEFAULT_CENTER}
          defaultZoom={12}
          mapTypeId={mapType}
          gestureHandling="greedy"
          fullscreenControl={false}
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="h-full w-full"
        >
          {selectedPlace && (
            <AdvancedMarker
              position={selectedPlace.position}
              title={selectedPlace.displayName}
              onClick={() => setInfoOpen(true)}
            >
              <Pin background="#10b981" borderColor="#065f46" glyphColor="#ffffff" />
            </AdvancedMarker>
          )}

          {selectedPlace && infoOpen && (
            <InfoWindow position={selectedPlace.position} onCloseClick={() => setInfoOpen(false)}>
              <div className="text-slate-900 text-xs max-w-[220px] space-y-1 p-0.5">
                <p className="font-bold leading-snug">{selectedPlace.displayName}</p>
                <p className="text-[11px] text-slate-600 leading-snug">{selectedPlace.formattedAddress}</p>
                {typeof selectedPlace.rating === 'number' && (
                  <p className="text-[11px] font-medium text-amber-700">
                    ★ {selectedPlace.rating.toFixed(1)}
                    {typeof selectedPlace.userRatingCount === 'number'
                      ? ` (${selectedPlace.userRatingCount.toLocaleString()})`
                      : ''}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleDirectionsToSelected}
                  className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-2 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Directions here
                </button>
              </div>
            </InfoWindow>
          )}

          {userPos && (
            <AdvancedMarker position={userPos} title="Your Location">
              <Pin background="#2563eb" borderColor="#ffffff" glyphColor="#ffffff" scale={0.9} />
            </AdvancedMarker>
          )}
        </GoogleMap>

        {/* Floating Map Type & My Location Controls */}
        <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
          <div className="inline-flex rounded-xl border border-white/15 bg-slate-950/85 backdrop-blur-md p-1 shadow-lg text-[11px]">
            {(
              [
                ['roadmap', 'Map', Layers01Icon],
                ['satellite', 'Satellite', Satellite01Icon],
                ['terrain', 'Terrain', MapsLocation01Icon],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundFx.playDockTap();
                  setMapType(id);
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition cursor-pointer',
                  mapType === id ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:bg-white/10',
                )}
              >
                <HugeiconsIcon icon={icon} size={12} />
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={locBusy}
            onClick={() => handleRequestMyLocation(false)}
            aria-label="Center map on my location"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 hover:bg-slate-900 backdrop-blur-md px-3 py-1.5 text-[11px] font-medium text-white shadow-lg cursor-pointer disabled:opacity-60"
          >
            <HugeiconsIcon icon={locBusy ? RefreshIcon : Gps01Icon} size={13} className={locBusy ? 'animate-spin' : 'text-sky-400'} />
            {locBusy ? 'Locating...' : 'My Location'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const GoogleMapsApp: React.FC = () => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();

  if (!apiKey) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-slate-200 space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
          <HugeiconsIcon icon={MapsLocation01Icon} size={24} />
        </div>
        <h3 className="text-base font-bold">Google Maps Not Configured</h3>
        <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
          Add <code className="font-mono text-slate-200">VITE_GOOGLE_MAPS_API_KEY</code> in{' '}
          <strong>Settings &gt; Secrets</strong> and restart the server to load interactive maps, place search, and directions.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en">
      <MapsWorkspaceInner />
    </APIProvider>
  );
};
