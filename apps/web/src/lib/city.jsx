import { createContext, useCallback, useContext, useState } from 'react';

const CITY_STORAGE_KEY = 'booktickets_city';
const LEGACY_CITY_STORAGE_KEY = 'ticketrush_city';
const DEFAULT_CITY = 'ho-chi-minh';

function readStoredCity() {
  try {
    const city = localStorage.getItem(CITY_STORAGE_KEY);
    if (city) return city;
    const legacyCity = localStorage.getItem(LEGACY_CITY_STORAGE_KEY);
    if (legacyCity) localStorage.setItem(CITY_STORAGE_KEY, legacyCity);
    return legacyCity || DEFAULT_CITY;
  } catch {
    return DEFAULT_CITY;
  }
}

function writeStoredCity(slug) {
  try {
    localStorage.setItem(CITY_STORAGE_KEY, slug);
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

const CityContext = createContext(null);

export function CityProvider({ children }) {
  const [city, setCityState] = useState(() => readStoredCity());

  const setCity = useCallback((nextCity) => {
    setCityState(nextCity);
    writeStoredCity(nextCity);
  }, []);

  return <CityContext.Provider value={{ city, setCity }}>{children}</CityContext.Provider>;
}

export function useCity() {
  const ctx = useContext(CityContext);
  if (!ctx) {
    throw new Error('useCity must be used inside CityProvider');
  }
  return ctx;
}
