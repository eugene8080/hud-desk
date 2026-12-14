// Weather for the HUD home's standard complications (2026-12-11, worker hud-complications; Eugene: "we should always
// be able to select standard things ... like all of the temperature, weather, battery").
//
// - Source: Open-Meteo (no key), fetched from the phone. Only a location leaves the phone, rounded to 2 decimals
//   (about 1 km), and for a typed place the place name to Open-Meteo's geocoding. Nothing goes through the bridge.
// - Location: the phone's GPS (navigator.geolocation), asked only when the user picks a weather field or presses
//   'Use my location' on the phone; else a place typed in Settings > HUD home. Without either the weather slots dim
//   and the phone says 'Set a place'. A refused or failed GPS request is reported once; nothing retries by itself.
// - Refresh: every 30 minutes while the HUD is on the glasses (hud-feed.ts); the last answer is kept in memory.
// - Units: temperatures in C or F (Settings switch, default from the phone's locale: F for the US); wind in km/h
//   (the renderer labels it KMH); sunrise and sunset as wall times at the place.
import type { HudWeather } from './hud-data';

export const HUD_WEATHER_PLACE_KEY = 'hud-weather-place';
export const HUD_WEATHER_UNIT_KEY = 'hud-weather-unit';
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const WEATHER_TTL_MS = 30 * 60_000;

export type WeatherUnit = 'c' | 'f';
export type WeatherPlace = { name: string; lat: number; lon: number; source: 'gps' | 'typed' };

export const round2 = (v: number) => Math.round(v * 100) / 100;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

// The saved place (JSON) or null: coordinates in range and already rounded.
export function parsePlace(raw: string | null | undefined): WeatherPlace | null {
  try {
    const v = JSON.parse(raw || 'null') as Partial<WeatherPlace> | null;
    if (!v || !finite(v.lat) || !finite(v.lon) || Math.abs(v.lat) > 90 || Math.abs(v.lon) > 180) return null;
    const name = typeof v.name === 'string' ? v.name.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 60) : '';
    return { name, lat: round2(v.lat), lon: round2(v.lon), source: v.source === 'gps' ? 'gps' : 'typed' };
  } catch { return null; }
}

// F where the phone's locale uses it (the US and its territories, Liberia, Myanmar, the Bahamas, Belize, Palau,
// the Cayman Islands); C elsewhere. A saved choice wins.
export function defaultUnit(locale: string | undefined): WeatherUnit {
  const region = /[-_]([A-Z]{2})\b/.exec(String(locale ?? ''))?.[1];
  return region && ['US', 'LR', 'MM', 'BS', 'BZ', 'PW', 'KY', 'PR', 'GU', 'VI', 'AS', 'MP'].includes(region) ? 'f' : 'c';
}
export const parseUnit = (saved: string | null | undefined, locale?: string): WeatherUnit => (saved === 'c' || saved === 'f' ? saved : defaultUnit(locale));

// WMO weather codes (Open-Meteo's weather_code) to the renderer's six drawn icons.
export function conditionOf(code: unknown): HudWeather['cond'] | undefined {
  if (!finite(code)) return undefined;
  if (code <= 1) return 'sun';
  if (code <= 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  return 'cloud';
}

export function forecastUrl(place: WeatherPlace, unit: WeatherUnit): string {
  const q = new URLSearchParams({
    latitude: round2(place.lat).toFixed(2), longitude: round2(place.lon).toFixed(2),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
    hourly: 'precipitation_probability',
    daily: 'sunrise,sunset', timezone: 'auto', forecast_days: '1',
    temperature_unit: unit === 'f' ? 'fahrenheit' : 'celsius', wind_speed_unit: 'kmh',
  });
  return `${FORECAST_URL}?${q}`;
}

// Open-Meteo's answer to the HUD's weather: every value checked; a missing one stays out (its slot dims).
export function parseForecast(body: unknown, unit: WeatherUnit = 'c'): HudWeather | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { current?: Record<string, unknown>; daily?: { sunrise?: unknown[]; sunset?: unknown[] };
    hourly?: { time?: unknown[]; precipitation_probability?: unknown[] } };
  const c = b.current ?? {};
  const cond = conditionOf(c.weather_code);
  // Current observations can be stamped at :15, :30 or :45. Match the local hour, without applying the phone's zone.
  const hour = typeof c.time === 'string' ? c.time.slice(0, 13) : null;
  const hourIndex = hour && Array.isArray(b.hourly?.time)
    ? b.hourly.time.findIndex(t => typeof t === 'string' && t.slice(0, 13) === hour) : -1;
  const rain = finite(c.precipitation_probability) ? c.precipitation_probability : b.hourly?.precipitation_probability?.[hourIndex];
  const hm = (v: unknown) => (typeof v === 'string' ? /T(\d{2}:\d{2})/.exec(v)?.[1] : undefined);
  const out: HudWeather = {
    ...(finite(c.temperature_2m) && { temp: c.temperature_2m, unit }),
    ...(finite(c.apparent_temperature) && { feels: c.apparent_temperature }),
    ...(finite(c.relative_humidity_2m) && { humidity: c.relative_humidity_2m }),
    ...(finite(c.wind_speed_10m) && { wind: c.wind_speed_10m }),
    ...(finite(rain) && { rain }),
    ...(cond && finite(c.weather_code) && { cond, code: c.weather_code }),
    ...(cond && (c.is_day === 0 || c.is_day === 1) && { isDay: c.is_day === 1 }),
    ...(hm(b.daily?.sunrise?.[0]) && { sunrise: hm(b.daily!.sunrise![0]) }),
    ...(hm(b.daily?.sunset?.[0]) && { sunset: hm(b.daily!.sunset![0]) }),
  };
  return Object.keys(out).length ? out : null;
}

export type GeolocationLike = { getCurrentPosition(ok: (p: { coords: { latitude: number; longitude: number } }) => void, fail: (e: { code?: number; message?: string }) => void, options?: object): void };

export type WeatherDeps = {
  fetch: typeof fetch;
  now(): number;
  geolocation(): GeolocationLike | undefined;
  load(key: string): Promise<string>;
  save(key: string, value: string): Promise<void>;
  locale(): string | undefined;
};

export function createHudWeather(deps: WeatherDeps) {
  let place: WeatherPlace | null = null;
  let unit: WeatherUnit = 'c';
  let kept: { key: string; at: number; value: HudWeather } | null = null;
  let lastError = '';

  async function load() {
    place = parsePlace(await deps.load(HUD_WEATHER_PLACE_KEY).catch(() => ''));
    unit = parseUnit(await deps.load(HUD_WEATHER_UNIT_KEY).catch(() => ''), deps.locale());
  }
  async function setPlace(next: WeatherPlace | null) {
    place = next ? { ...next, lat: round2(next.lat), lon: round2(next.lon) } : null;
    kept = null;
    await deps.save(HUD_WEATHER_PLACE_KEY, place ? JSON.stringify(place) : '');
  }

  return {
    load,
    place: () => place,
    unit: () => unit,
    error: () => lastError,
    async setUnit(next: WeatherUnit) { unit = next; kept = null; await deps.save(HUD_WEATHER_UNIT_KEY, next); },
    setPlace,
    // The phone's position, rounded before it is kept or sent. Resolves to the place, or throws a short reason
    // ('unavailable': no geolocation in this WebView; 'denied'; 'failed'). Never retried by itself.
    async useGps(): Promise<WeatherPlace> {
      const geo = deps.geolocation();
      if (!geo) { lastError = 'unavailable'; throw new Error('unavailable'); }
      const coords = await new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
        geo.getCurrentPosition(p => resolve(p.coords), e => reject(new Error(e?.code === 1 ? 'denied' : 'failed')),
          { enableHighAccuracy: false, maximumAge: 30 * 60_000, timeout: 15_000 });
      }).catch((e: Error) => { lastError = e.message; throw e; });
      const next: WeatherPlace = { name: '', lat: round2(coords.latitude), lon: round2(coords.longitude), source: 'gps' };
      await setPlace(next);
      lastError = '';
      return next;
    },
    // A place typed on the phone: Open-Meteo's geocoding, first match. Throws 'not-found' or 'failed'.
    async findPlace(name: string): Promise<WeatherPlace> {
      const q = name.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 80);
      if (!q) throw new Error('not-found');
      const response = await deps.fetch(`${GEOCODE_URL}?${new URLSearchParams({ name: q, count: '1', format: 'json' })}`).catch(() => null);
      if (!response?.ok) throw new Error('failed');
      const body = await response.json().catch(() => null) as { results?: { name?: string; latitude?: number; longitude?: number; country?: string; admin1?: string }[] } | null;
      const hit = body?.results?.[0];
      if (!hit || !finite(hit.latitude) || !finite(hit.longitude)) throw new Error('not-found');
      const next: WeatherPlace = { name: [hit.name, hit.country].filter(Boolean).join(', ').slice(0, 60), lat: hit.latitude, lon: hit.longitude, source: 'typed' };
      await setPlace(next);
      return place!;
    },
    // The weather at the saved place: kept 30 minutes; null without a place or on a failure (the last answer stays
    // on the glasses through hud-feed's state).
    async read(): Promise<HudWeather | null> {
      if (!place) return null;
      const requestedUnit = unit;
      const key = `${place.lat},${place.lon},${requestedUnit}`;
      if (kept && kept.key === key && deps.now() - kept.at < WEATHER_TTL_MS) return kept.value;
      const response = await deps.fetch(forecastUrl(place, requestedUnit)).catch(() => null);
      if (!response?.ok) { lastError = 'failed'; return null; }
      const value = parseForecast(await response.json().catch(() => null), requestedUnit);
      if (!value) { lastError = 'failed'; return null; }
      lastError = '';
      kept = { key, at: deps.now(), value };
      return value;
    },
  };
}
export type HudWeatherSource = ReturnType<typeof createHudWeather>;
