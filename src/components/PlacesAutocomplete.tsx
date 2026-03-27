import { useEffect, useRef, useState } from "react";
import { IconLoader2, IconSearch } from "@tabler/icons-react";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    _mapsApiLoading?: boolean;
    _mapsApiLoaded?: boolean;
    _mapsApiCallbacks?: Array<() => void>;
  }
}

interface PlacesAutocompleteProps {
  apiKey: string;
  onPlaceSelect: (lat: number, lng: number, address: string) => void;
  /** Called after a place is successfully geocoded. */
  onSubmit?: (place: ResolvedPlace) => void;
  variant?: "default" | "topbar";
  placeholder?: string;
}

export interface ResolvedPlace {
  lat: number;
  lng: number;
  address: string;
}

function loadMapsApi(apiKey: string): Promise<void> {
  if (window._mapsApiLoaded) return Promise.resolve();

  if (window._mapsApiLoading) {
    return new Promise((resolve) => {
      window._mapsApiCallbacks = window._mapsApiCallbacks || [];
      window._mapsApiCallbacks.push(resolve);
    });
  }

  window._mapsApiLoading = true;
  window._mapsApiCallbacks = window._mapsApiCallbacks || [];

  return new Promise((resolve) => {
    window._mapsApiCallbacks?.push(resolve);

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      window._mapsApiLoaded = true;
      window._mapsApiLoading = false;
      window._mapsApiCallbacks?.forEach((callback) => callback());
      window._mapsApiCallbacks = [];
    };

    document.head.appendChild(script);
  });
}

export function PlacesAutocomplete({
  apiKey,
  onPlaceSelect,
  onSubmit,
  variant = "default",
  placeholder = "Search for an address or location...",
}: PlacesAutocompleteProps) {
  const [inputValue, setInputValue] = useState("");
  const [predictions, setPredictions] = useState<
    google.maps.places.AutocompletePrediction[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showPredictions, setShowPredictions] = useState(false);
  const [mapsReady, setMapsReady] = useState(false);
  const autocompleteServiceRef =
    useRef<google.maps.places.AutocompleteService | null>(null);
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const topbarStyle = variant === "topbar";
  // Track whether we should call onSubmit after the next geocode completes
  const submitAfterGeocodeRef = useRef(false);
  // Keep a stable ref to onSubmit so the geocode callback always has the latest version
  const onSubmitRef = useRef(onSubmit);
  useEffect(() => { onSubmitRef.current = onSubmit; }, [onSubmit]);

  useEffect(() => {
    loadMapsApi(apiKey).then(() => {
      autocompleteServiceRef.current =
        new google.maps.places.AutocompleteService();
      geocoderRef.current = new google.maps.Geocoder();
      setMapsReady(true);
    });
  }, [apiKey]);

  useEffect(() => {
    if (!inputValue || !mapsReady || !autocompleteServiceRef.current) {
      setPredictions([]);
      return;
    }

    const timer = setTimeout(() => {
      setIsLoading(true);
      autocompleteServiceRef.current?.getPlacePredictions(
        { input: inputValue },
        (results, status) => {
          setIsLoading(false);
          if (status === google.maps.places.PlacesServiceStatus.OK && results) {
            setPredictions(results);
            setShowPredictions(true);
            return;
          }
          setPredictions([]);
        },
      );
    }, 300);

    return () => clearTimeout(timer);
  }, [inputValue, mapsReady]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setShowPredictions(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const submitResolvedPlace = (place: ResolvedPlace) => {
    onPlaceSelect(place.lat, place.lng, place.address);
    if (submitAfterGeocodeRef.current) {
      onSubmitRef.current?.(place);
    }
    submitAfterGeocodeRef.current = false;
  };

  const geocodeRequest = (
    request: { placeId?: string; address?: string },
    displayValue: string,
    shouldSubmit = false,
  ) => {
    if (!geocoderRef.current) return;

    setInputValue(displayValue);
    setShowPredictions(false);
    setIsLoading(true);
    submitAfterGeocodeRef.current = shouldSubmit;

    geocoderRef.current.geocode(
      request,
      (results, status) => {
        setIsLoading(false);
        if (status === "OK" && results?.[0]) {
          const location = results[0].geometry.location;
          submitResolvedPlace({
            lat: location.lat(),
            lng: location.lng(),
            address: results[0].formatted_address,
          });
          return;
        }
        submitAfterGeocodeRef.current = false;
      },
    );
  };

  const handlePredictionClick = (
    prediction: google.maps.places.AutocompletePrediction,
    shouldSubmit = false,
  ) => {
    geocodeRequest(
      { placeId: prediction.place_id },
      prediction.description,
      shouldSubmit,
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Input
          type="text"
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          onFocus={() => predictions.length > 0 && setShowPredictions(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (predictions.length > 0) {
                handlePredictionClick(predictions[0], true);
              } else if (inputValue.trim()) {
                geocodeRequest(
                  { address: inputValue.trim() },
                  inputValue.trim(),
                  true,
                );
              }
            }
            if (event.key === "Escape") {
              setShowPredictions(false);
            }
          }}
          placeholder={placeholder}
          className={cn(
            "pr-10 shadow-none",
            topbarStyle && "h-10 bg-background/95",
          )}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 flex h-4 w-4 -translate-y-1/2 items-center justify-center text-muted-foreground">
          {isLoading ? (
            <IconLoader2 className="h-4 w-4 animate-spin" stroke={1.9} />
          ) : (
            <IconSearch className="h-4 w-4" stroke={1.9} />
          )}
        </span>
      </div>

      {showPredictions && predictions.length > 0 && (
        <Card className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-60 overflow-y-auto p-1 shadow-xl">
          {predictions.map((prediction) => (
            <button
              key={prediction.place_id}
              type="button"
              className="flex w-full flex-col gap-0.5 rounded-none px-3 py-2 text-left transition hover:bg-accent"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handlePredictionClick(prediction, true)}
            >
              <span className="text-sm font-medium text-foreground">
                {prediction.structured_formatting.main_text}
              </span>
              <span className="text-xs text-muted-foreground">
                {prediction.structured_formatting.secondary_text}
              </span>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
