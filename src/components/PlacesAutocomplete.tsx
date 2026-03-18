import { useEffect, useRef, useState } from "react";
import { MinimalisticMagnifier, Refresh } from "@solar-icons/react";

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
  /** Called after a place is successfully geocoded — use to trigger terrain setup */
  onSubmit?: () => void;
  /** Apply Blender-style dark theme instead of the default viewer-input style */
  blenderStyle?: boolean;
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
  blenderStyle = false,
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

  const handlePredictionClick = (
    prediction: google.maps.places.AutocompletePrediction,
    shouldSubmit = false,
  ) => {
    if (!geocoderRef.current) return;

    setInputValue(prediction.description);
    setShowPredictions(false);
    setIsLoading(true);
    // Mark whether to call onSubmit after geocode
    submitAfterGeocodeRef.current = shouldSubmit;

    geocoderRef.current.geocode(
      { placeId: prediction.place_id },
      (results, status) => {
        setIsLoading(false);
        if (status === "OK" && results?.[0]) {
          const location = results[0].geometry.location;
          onPlaceSelect(
            location.lat(),
            location.lng(),
            results[0].formatted_address,
          );
          // If we should submit (Enter or click from dropdown), call onSubmit
          if (submitAfterGeocodeRef.current && onSubmitRef.current) {
            // Small delay so that the parent state update from onPlaceSelect settles
            // and the ref is updated to the latest initGoogleTiles callback
            setTimeout(() => {
              onSubmitRef.current?.();
            }, 80);
          }
          submitAfterGeocodeRef.current = false;
        }
      },
    );
  };

  const inputClass = blenderStyle
    ? "h-[26px] w-full rounded-[3px] px-2 text-[12px] text-[#e0e0e0] outline-none transition placeholder:text-[#666666] focus:bg-[#505050]"
    : "viewer-input pr-10";

  const inputStyle = blenderStyle
    ? {
        background: "#404040",
        border: "1px solid #4a4a4a",
        boxShadow: "inset 0 1px 0 0 rgba(0,0,0,0.35)",
        color: "#e0e0e0",
      }
    : undefined;

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <input
          type="text"
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          onFocus={() => predictions.length > 0 && setShowPredictions(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (predictions.length > 0) {
                // Select first prediction and submit
                handlePredictionClick(predictions[0], true);
              } else if (inputValue.trim() && onSubmit) {
                // No predictions yet but user pressed Enter — just submit
                onSubmit();
              }
            }
            if (event.key === "Escape") {
              setShowPredictions(false);
            }
          }}
          placeholder="Search for an address or location…"
          className={inputClass}
          style={inputStyle}
        />
        {!blenderStyle && (
          <span className="pointer-events-none absolute top-1/2 right-3 flex h-4 w-4 -translate-y-1/2 items-center justify-center text-[#9a9a9a]">
            {isLoading ? (
              <Refresh className="h-4 w-4 animate-spin" />
            ) : (
              <MinimalisticMagnifier className="h-4 w-4" />
            )}
          </span>
        )}
      </div>

      {showPredictions && predictions.length > 0 && (
        <div
          className="absolute top-[calc(100%+2px)] right-0 left-0 z-50 overflow-y-auto rounded-[3px] p-0.5"
          style={{
            maxHeight: 240,
            background: blenderStyle ? "#2d2d2d" : "rgba(30,30,32,0.97)",
            border: blenderStyle ? "1px solid #4a4a4a" : undefined,
            boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
          }}
        >
          {predictions.map((prediction) => (
            <button
              key={prediction.place_id}
              type="button"
              className="flex w-full flex-col gap-0.5 rounded-[3px] border-0 bg-transparent px-2 py-1.5 text-left transition"
              style={{ background: "transparent" }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.07)";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background = "transparent";
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handlePredictionClick(prediction, true)}
            >
              <span className="text-[12px] text-[#e0e0e0]">
                {prediction.structured_formatting.main_text}
              </span>
              <span className="text-[10px]" style={{ color: "#9a9a9a" }}>
                {prediction.structured_formatting.secondary_text}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
