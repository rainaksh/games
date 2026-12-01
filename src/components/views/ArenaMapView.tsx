import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiIsLoaded,
  useApiLoadingStatus,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Compass,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Route as RouteIcon,
  Search,
  Star,
  X,
} from 'lucide-react';
import { RGSBrandLogo } from '../RGSBrandLogo';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_CENTER: google.maps.LatLngLiteral = { lat: 28.6139, lng: 77.209 };

type TravelModeOption = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

interface PlaceResultItem {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: google.maps.LatLngLiteral;
  rating?: number | null;
  userRatingCount?: number | null;
  businessStatus?: string | null;
  googleMapsURI?: string | null;
  viewport?: google.maps.LatLngBounds | null;
}

interface RouteSummary {
  destinationName: string;
  distanceKm: string;
  durationMins: number;
  travelMode: TravelModeOption;
}

interface ArenaMapViewProps {
  darkMode?: boolean;
  compact?: boolean;
}

const NEARBY_CATEGORIES: { id: string; label: string; primaryType: string }[] = [
  { id: 'cafe', label: 'Cafes & Lounges', primaryType: 'cafe' },
  { id: 'restaurant', label: 'Food & Hangouts', primaryType: 'restaurant' },
  { id: 'shopping_mall', label: 'Malls & Arcades', primaryType: 'shopping_mall' },
  { id: 'park', label: 'Parks & Meetups', primaryType: 'park' },
  { id: 'movie_theater', label: 'Cinemas', primaryType: 'movie_theater' },
];

function isQuotaError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : JSON.stringify(err ?? '');
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('OVER_QUERY_LIMIT') ||
    raw.includes('OverQuotaMapError') ||
    raw.includes('QuotaExceededError') ||
    /\b429\b/.test(raw)
  );
}

function notifyIfQuotaError(err: unknown): boolean {
  if (isQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function toLatLngLiteral(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): google.maps.LatLngLiteral | null {
  if (!loc) return null;
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    const ll = loc as google.maps.LatLng;
    return { lat: ll.lat(), lng: ll.lng() };
  }
  const lit = loc as google.maps.LatLngLiteral;
  if (typeof lit.lat === 'number' && typeof lit.lng === 'number') {
    return { lat: lit.lat, lng: lit.lng };
  }
  return null;
}

function mapPlaceToItem(place: google.maps.places.Place): PlaceResultItem | null {
  const loc = toLatLngLiteral(place.location);
  if (!loc) return null;
  return {
    id: place.id || `${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}`,
    displayName: place.displayName || 'Selected Place',
    formattedAddress: place.formattedAddress || '',
    location: loc,
    rating: place.rating,
    userRatingCount: place.userRatingCount,
    businessStatus: place.businessStatus ? String(place.businessStatus) : null,
    googleMapsURI: place.googleMapsURI,
    viewport: place.viewport,
  };
}

interface PlaceMarkerWithInfoWindowProps {
  item: PlaceResultItem;
  isSelected: boolean;
  computingRoute: boolean;
  onSelect: (item: PlaceResultItem) => void;
  onClose: () => void;
  onComputeRoute: (item: PlaceResultItem) => void;
}

const PlaceMarkerWithInfoWindow: React.FC<PlaceMarkerWithInfoWindowProps> = ({
  item,
  isSelected,
  computingRoute,
  onSelect,
  onClose,
  onComputeRoute,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={item.location}
        title={item.displayName}
        onClick={() => onSelect(item)}
      >
        <Pin
          background={isSelected ? '#f59e0b' : '#06b6d4'}
          borderColor={isSelected ? '#b45309' : '#0e7490'}
          glyphColor="#0f172a"
          scale={isSelected ? 1.2 : 1}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="text-slate-900 space-y-1.5 p-0.5 text-xs">
            <div className="font-bold text-sm">{item.displayName}</div>
            {item.formattedAddress && (
              <div className="text-slate-600">{item.formattedAddress}</div>
            )}
            {typeof item.rating === 'number' && (
              <div className="inline-flex items-center gap-1 font-semibold text-amber-600">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                <span>
                  {item.rating.toFixed(1)}
                  {item.userRatingCount
                    ? ` (${item.userRatingCount.toLocaleString()})`
                    : ''}
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={computingRoute}
                onClick={() => onComputeRoute(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold"
              >
                <Navigation className="w-3 h-3" />
                <span>{computingRoute ? 'Routing...' : 'Directions'}</span>
              </button>
              {item.googleMapsURI && (
                <a
                  href={item.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold"
                >
                  <span>Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface ArenaMapWorkspaceProps {
  darkMode: boolean;
  compact: boolean;
}

const ArenaMapWorkspace: React.FC<ArenaMapWorkspaceProps> = ({ darkMode, compact }) => {
  const map = useMap();
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [mapCenter, setMapCenter] = useState<google.maps.LatLngLiteral>(DEFAULT_CENTER);
  const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  const [places, setPlaces] = useState<PlaceResultItem[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceResultItem | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Routes API state & active polyline cleanup ref
  const [travelMode, setTravelMode] = useState<TravelModeOption>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [computingRoute, setComputingRoute] = useState(false);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [loadingStatus]);

  const clearRoutePolylines = useCallback(() => {
    polylinesRef.current.forEach((line) => line.setMap(null));
    polylinesRef.current = [];
    setRouteSummary(null);
  }, []);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((line) => line.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  const resetAutocompleteSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  // Debounced Places Autocomplete (New) with session token
  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        setLoadingSuggestions(true);
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          locationBias: userLocation || mapCenter,
        });
        if (!cancelled) {
          setSuggestions(res.suggestions ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setSuggestions([]);
          if (notifyIfQuotaError(err)) {
            setErrorMessage('Google Maps quota limit reached. Please try again later.');
          }
        }
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, searchInput, userLocation, mapCenter]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Geolocation is not supported by this browser.');
      return;
    }
    setLocatingUser(true);
    setErrorMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setMapCenter(coords);
        if (map) {
          map.panTo(coords);
          map.setZoom(14);
        }
        setStatusMessage('Centered map on your current GPS location.');
        setLocatingUser(false);
      },
      (err) => {
        setLocatingUser(false);
        setErrorMessage(
          err.code === err.PERMISSION_DENIED
            ? 'Location access was declined. You can still search any city or hangout spot.'
            : 'Unable to determine your current GPS location.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSelectSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setErrorMessage('');
    setStatusMessage('');
    setSearchingPlaces(true);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
          'rating',
          'userRatingCount',
          'businessStatus',
          'googleMapsURI',
        ],
      });
      const item = mapPlaceToItem(place);
      if (item) {
        setPlaces([item]);
        setSelectedPlace(item);
        setMapCenter(item.location);
        setSearchInput(item.displayName);
        if (map) {
          if (item.viewport) map.fitBounds(item.viewport);
          else {
            map.panTo(item.location);
            map.setZoom(15);
          }
        }
      }
      resetAutocompleteSession();
    } catch (err) {
      if (notifyIfQuotaError(err)) {
        setErrorMessage('Google Maps quota limit reached while loading place details.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load place details.');
      }
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const queryText = searchInput.trim();
    if (!placesLib || !queryText) return;

    setSearchingPlaces(true);
    setErrorMessage('');
    setStatusMessage('');
    setActiveCategory('');
    setSuggestions([]);
    clearRoutePolylines();

    try {
      const { places: foundPlaces } = await placesLib.Place.searchByText({
        textQuery: queryText,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'businessStatus',
          'googleMapsURI',
        ],
        locationBias: map?.getBounds() ?? userLocation ?? mapCenter,
        maxResultCount: 10,
        internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
      });

      const mapped = (foundPlaces ?? [])
        .map(mapPlaceToItem)
        .filter((item): item is PlaceResultItem => item !== null);

      setPlaces(mapped);
      if (mapped.length > 0) {
        setSelectedPlace(mapped[0]);
        setStatusMessage(`Found ${mapped.length} live result${mapped.length === 1 ? '' : 's'} for "${queryText}".`);
        if (map) {
          const bounds = new google.maps.LatLngBounds();
          mapped.forEach((p) => bounds.extend(p.location));
          map.fitBounds(bounds);
        }
      } else {
        setSelectedPlace(null);
        setStatusMessage(`No matching places found for "${queryText}". Try a broader query or pan the map.`);
      }
    } catch (err) {
      if (notifyIfQuotaError(err)) {
        setErrorMessage('Google Maps Places quota limit reached.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to complete place search.');
      }
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleNearbyCategory = async (primaryType: string, label: string) => {
    if (!placesLib) return;
    setActiveCategory(primaryType);
    setSearchingPlaces(true);
    setErrorMessage('');
    setStatusMessage('');
    setSuggestions([]);
    clearRoutePolylines();

    const searchCenter = userLocation || toLatLngLiteral(map?.getCenter()) || mapCenter;

    try {
      const { places: nearby } = await placesLib.Place.searchNearby({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'businessStatus',
          'googleMapsURI',
        ],
        locationRestriction: {
          center: searchCenter,
          radius: 4000,
        },
        includedPrimaryTypes: [primaryType],
        maxResultCount: 10,
        rankPreference: placesLib.SearchNearbyRankPreference.POPULARITY,
        internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
      });

      const mapped = (nearby ?? [])
        .map(mapPlaceToItem)
        .filter((item): item is PlaceResultItem => item !== null);

      setPlaces(mapped);
      if (mapped.length > 0) {
        setSelectedPlace(mapped[0]);
        setStatusMessage(`Showing ${mapped.length} nearby ${label.toLowerCase()} within 4 km.`);
        if (map) {
          const bounds = new google.maps.LatLngBounds();
          bounds.extend(searchCenter);
          mapped.forEach((p) => bounds.extend(p.location));
          map.fitBounds(bounds);
        }
      } else {
        setSelectedPlace(null);
        setStatusMessage(`No nearby ${label.toLowerCase()} found in this area. Pan the map or search a city.`);
      }
    } catch (err) {
      if (notifyIfQuotaError(err)) {
        setErrorMessage('Google Maps Places quota limit reached.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Nearby search failed.');
      }
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleComputeRoute = async (destinationPlace: PlaceResultItem, modeOverride?: TravelModeOption) => {
    if (!routesLib || !map) return;
    const modeToUse = modeOverride ?? travelMode;
    const originCoords = userLocation || toLatLngLiteral(map.getCenter()) || mapCenter;

    clearRoutePolylines();
    setComputingRoute(true);
    setErrorMessage('');

    try {
      const response = await routesLib.Route.computeRoutes({
        origin: originCoords,
        destination: destinationPlace.location,
        travelMode: modeToUse as unknown as google.maps.TravelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
        internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
      });

      const primaryRoute = response.routes?.[0];
      if (!primaryRoute) {
        setStatusMessage(`No ${modeToUse.toLowerCase()} route available to ${destinationPlace.displayName}.`);
        return;
      }

      const lines = primaryRoute.createPolylines();
      lines.forEach((line) => {
        line.setOptions({
          strokeColor: '#06b6d4',
          strokeWeight: 5,
          strokeOpacity: 0.9,
        });
        line.setMap(map);
      });
      polylinesRef.current = lines;

      if (primaryRoute.viewport) {
        map.fitBounds(primaryRoute.viewport);
      }

      const distanceKm = ((primaryRoute.distanceMeters ?? 0) / 1000).toFixed(1);
      const durationMins = Math.max(1, Math.round((primaryRoute.durationMillis ?? 0) / 60000));
      setRouteSummary({
        destinationName: destinationPlace.displayName,
        distanceKm,
        durationMins,
        travelMode: modeToUse,
      });
    } catch (err) {
      if (notifyIfQuotaError(err)) {
        setErrorMessage('Google Maps Routes quota limit reached.');
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to compute route right now.'
        );
      }
    } finally {
      setComputingRoute(false);
    }
  };

  const handleSelectPlace = (item: PlaceResultItem) => {
    setSelectedPlace(item);
    if (map) {
      map.panTo(item.location);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search Bar & GPS Row */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <form onSubmit={handleTextSearch} className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search gaming cafes, lounges, cities, or landmarks..."
            aria-label="Search places on Google Maps"
            className="w-full pl-10 pr-24 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                resetAutocompleteSession();
              }}
              className="absolute right-20 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="submit"
            disabled={!isLoaded || searchingPlaces || !searchInput.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 transition-colors"
          >
            {searchingPlaces ? 'Wait...' : 'Search'}
          </button>

          {/* Autocomplete Dropdown */}
          {(suggestions.length > 0 || loadingSuggestions) && (
            <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {loadingSuggestions && suggestions.length === 0 && (
                <div className="px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-500" />
                  <span>Loading place suggestions...</span>
                </div>
              )}
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.placePrediction?.placeId || idx}`}
                  type="button"
                  onClick={() => void handleSelectSuggestion(s)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-cyan-500/10 text-xs flex items-start gap-2 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-cyan-500 shrink-0 mt-0.5" />
                  <span className="truncate font-medium">
                    {s.placePrediction?.text.text || 'Place'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </form>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locatingUser}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-xs font-bold shrink-0 transition-colors disabled:opacity-60"
        >
          {locatingUser ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Crosshair className="w-4 h-4" />
          )}
          <span>{locatingUser ? 'Locating...' : 'Use My GPS'}</span>
        </button>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-500 mr-1">Explore Nearby:</span>
        {NEARBY_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            disabled={!isLoaded || searchingPlaces}
            onClick={() => void handleNearbyCategory(cat.primaryType, cat.label)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
              activeCategory === cat.primaryType
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Inline Status / Error Feedback */}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && !errorMessage && (
        <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-700 dark:text-cyan-300 flex items-center gap-2">
          <Compass className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Active Route Summary Bar */}
      {routeSummary && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
            <RouteIcon className="w-4 h-4 shrink-0" />
            <span>
              Route to <strong>{routeSummary.destinationName}</strong> ({routeSummary.travelMode}):{' '}
              <strong>{routeSummary.distanceKm} km</strong> · ~<strong>{routeSummary.durationMins} mins</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={clearRoutePolylines}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 font-bold text-emerald-800 dark:text-emerald-200"
          >
            Clear Route
          </button>
        </div>
      )}

      {/* Map + Results Grid */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'} gap-4`}>
        {/* Map Container (Explicit Height per CF2) */}
        <div
          className={`${compact ? 'h-[320px] sm:h-[360px]' : 'lg:col-span-8 h-[380px] sm:h-[480px]'} w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 relative`}
        >
          {!isLoaded && loadingStatus !== APILoadingStatus.FAILED && loadingStatus !== APILoadingStatus.AUTH_FAILURE && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/20 backdrop-blur-[1px]">
              <div className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 shadow-lg text-xs font-semibold flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
                <span>Loading Google Maps...</span>
              </div>
            </div>
          )}

          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            colorScheme={darkMode ? ColorScheme.DARK : ColorScheme.LIGHT}
            internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
            style={{ width: '100%', height: '100%' }}
            onCameraChanged={(ev) => {
              setMapCenter(ev.detail.center);
            }}
          >
            {userLocation && (
              <AdvancedMarker position={userLocation} title="Your GPS Location">
                <Pin background="#10b981" borderColor="#047857" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}

            {places.map((item) => (
              <PlaceMarkerWithInfoWindow
                key={item.id}
                item={item}
                isSelected={selectedPlace?.id === item.id}
                computingRoute={computingRoute}
                onSelect={handleSelectPlace}
                onClose={() => setSelectedPlace(null)}
                onComputeRoute={(target) => void handleComputeRoute(target)}
              />
            ))}
          </GoogleMap>
        </div>

        {/* Results & Directions Panel */}
        <div
          className={`${compact ? '' : 'lg:col-span-4'} rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex flex-col gap-3 max-h-[480px]`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Live Places ({places.length})
            </h3>
            <select
              value={travelMode}
              onChange={(e) => {
                const nextMode = e.target.value as TravelModeOption;
                setTravelMode(nextMode);
                if (selectedPlace && routeSummary) {
                  void handleComputeRoute(selectedPlace, nextMode);
                }
              }}
              aria-label="Travel mode for directions"
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
            >
              <option value="DRIVING">Driving</option>
              <option value="WALKING">Walking</option>
              <option value="BICYCLING">Cycling</option>
              <option value="TRANSIT">Transit</option>
            </select>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
            {places.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 text-center space-y-1.5">
                <MapPin className="w-5 h-5 mx-auto text-cyan-500" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Search or tap a nearby category
                </p>
                <p>
                  Every location, address, rating, and route is fetched live from Google Maps Platform.
                </p>
              </div>
            ) : (
              places.map((item) => {
                const active = selectedPlace?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-all text-xs space-y-1.5 ${
                      active
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPlace(item)}
                      className="w-full text-left space-y-1"
                    >
                      <div className="font-bold text-slate-900 dark:text-white flex items-start justify-between gap-2">
                        <span>{item.displayName}</span>
                        {typeof item.rating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold shrink-0">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {item.rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      {item.formattedAddress && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          {item.formattedAddress}
                        </div>
                      )}
                    </button>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={computingRoute}
                        onClick={() => {
                          handleSelectPlace(item);
                          void handleComputeRoute(item);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px]"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Directions</span>
                      </button>
                      {item.googleMapsURI && (
                        <a
                          href={item.googleMapsURI}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ArenaMapView: React.FC<ArenaMapViewProps> = ({
  darkMode = false,
  compact = false,
}) => {
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-center space-y-2">
        <MapPin className="w-6 h-6 text-amber-500 mx-auto" />
        <div className="text-sm font-bold">Google Maps API Key Not Configured</div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Set <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in your environment to enable the interactive RGS Rainaksh &amp; Hangout Map.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      {!compact && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <RGSBrandLogo variant="inline" />
              <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 text-[11px] font-bold">
                Live Google Maps
              </span>
            </div>
            <h2 className="text-lg font-extrabold">Rainaksh &amp; Hangout Locator</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Search real local cafes, gaming hangouts, and meetup landmarks with live Google Maps directions.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-5 shadow-sm">
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          libraries={['places', 'marker', 'routes']}
          language="en"
          region="IN"
        >
          <ArenaMapWorkspace darkMode={darkMode} compact={compact} />
        </APIProvider>
      </div>
    </section>
  );
};

export default ArenaMapView;
