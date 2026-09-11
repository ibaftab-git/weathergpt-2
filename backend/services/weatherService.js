const GEOCODING_API_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_API_URL = "https://api.weatherapi.com/v1/forecast.json";
const FORECAST_DAYS = 7;

const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;
const weatherCache = new Map();

// Normalized WeatherGPT condition strings for WeatherAPI condition codes.
// The strings are chosen so that alertService.js keeps working unchanged:
// - "Thunderstorm ..." (startsWith check)
// - "Heavy rain", "Heavy freezing rain", "Violent rain showers" (exact set)
// - anything containing "snow" (snow alert check)
// and the frontend emoji keywords (rain, snow, drizzle, shower, fog,
// clear, partly cloudy, cloud) keep matching.
const WEATHERAPI_CONDITIONS = {
  1000: "Clear sky",
  1003: "Partly cloudy",
  1006: "Cloudy",
  1009: "Overcast",
  1030: "Mist",
  1063: "Patchy rain nearby",
  1066: "Patchy snow possible",
  1069: "Snow",
  1072: "Light freezing rain",
  1087: "Thunderstorm",
  1114: "Blowing snow",
  1135: "Fog",
  1147: "Freezing fog",
  1150: "Light drizzle",
  1153: "Light drizzle",
  1168: "Light freezing rain",
  1171: "Heavy freezing rain",
  1180: "Light rain",
  1183: "Light rain",
  1186: "Moderate rain at times",
  1189: "Moderate rain",
  1192: "Heavy rain",
  1195: "Heavy rain",
  1198: "Light freezing rain",
  1201: "Heavy freezing rain",
  1204: "Snow",
  1207: "Heavy snow",
  1210: "Light snow",
  1213: "Light snow",
  1216: "Snow",
  1219: "Snow",
  1222: "Heavy snow",
  1225: "Heavy snow",
  1237: "Heavy freezing rain",
  1240: "Light rain shower",
  1243: "Violent rain showers",
  1246: "Violent rain showers",
  1249: "Snow",
  1252: "Heavy snow",
  1255: "Light snow showers",
  1258: "Heavy snow showers",
  1261: "Light freezing rain",
  1264: "Heavy freezing rain",
  1273: "Thunderstorm with light rain",
  1276: "Thunderstorm with rain",
  1279: "Thunderstorm with light snow",
  1282: "Thunderstorm with heavy snow"
};

async function fetchJson(url, errorMessage) {
  const apiResponse = await fetch(url);

  if (!apiResponse.ok) {
    // Never include the URL in error details because the WeatherAPI
    // forecast URL contains the API key as a query parameter.
    let detail = `Status: ${apiResponse.status}`;

    try {
      const errorBody = await apiResponse.clone().json();

      if (errorBody && typeof errorBody.reason === "string") {
        // Open-Meteo geocoding error format.
        detail += ` Reason: ${errorBody.reason}`;
      } else if (errorBody?.error?.message) {
        // WeatherAPI error format: { error: { code, message } }.
        detail += ` ${errorBody.error.message}`;
      }
    } catch {
      // Response body was not valid JSON or could not be parsed.
    }

    throw new Error(`${errorMessage} ${detail}`);
  }

  return apiResponse.json();
}

function weatherCacheKey(location) {
  return `${location.latitude},${location.longitude}`;
}

function getWeatherCacheEntry(location) {
  const entry = weatherCache.get(weatherCacheKey(location));
  if (!entry) return null;
  if (Date.now() - entry.timestamp > WEATHER_CACHE_TTL_MS) {
    weatherCache.delete(weatherCacheKey(location));
    return null;
  }
  return entry.data;
}

function setWeatherCacheEntry(location, data) {
  weatherCache.set(weatherCacheKey(location), { data, timestamp: Date.now() });
}

function getWeatherCondition(condition) {
  const mappedCondition = WEATHERAPI_CONDITIONS[condition?.code];

  if (mappedCondition) {
    return mappedCondition;
  }

  return normalizeConditionText(condition?.text);
}

// Keyword-based fallback for condition codes that are not in the map.
// Thunderstorm and snow wording is normalized so alertService.js keeps
// recognizing it; rain/shower/drizzle/fog/cloud/clear wording is passed
// through so the frontend emoji matching keeps working.
function normalizeConditionText(text) {
  const value = typeof text === "string" ? text.trim() : "";

  if (!value) {
    return "Unknown weather condition";
  }

  if (/thunder/i.test(value)) {
    return /snow/i.test(value)
      ? "Thunderstorm with heavy snow"
      : "Thunderstorm with rain";
  }

  if (/blizzard/i.test(value)) {
    return "Heavy snow";
  }

  if (/sleet/i.test(value)) {
    return "Snow";
  }

  if (/ice/i.test(value)) {
    return "Freezing rain";
  }

  return value;
}

function unixTimestampToISO(timestamp) {
  return new Date(timestamp * 1000).toISOString();
}

function toFiniteNumber(value) {
  const number = typeof value === "string" && value.trim() !== ""
    ? Number(value)
    : value;

  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

// Location resolution uses the same keyless geocoder as the production
// Open-Meteo provider. WeatherAPI's own search endpoint ranks a bare
// "Delhi" query as "Delhi, Ontario, Canada" (verified live), so it is
// not used to resolve ambiguous city names.
async function findLocation(city) {
  const searchParameters = new URLSearchParams({
    name: city,
    count: "1",
    language: "en",
    format: "json"
  });

  const url = `${GEOCODING_API_URL}?${searchParameters.toString()}`;
  const locationData = await fetchJson(url, "Could not search for the city.");

  return locationData.results ? locationData.results[0] : null;
}

async function getRawWeather(location) {
  const cached = getWeatherCacheEntry(location);
  if (cached) {
    console.log("Weather cache hit");
    return cached;
  }

  console.log("Weather cache miss");
  const forecastParameters = new URLSearchParams({
    q: `${location.latitude},${location.longitude}`,
    days: String(FORECAST_DAYS),
    aqi: "no",
    alerts: "no",
    key: process.env.WEATHERAPI_API_KEY
  });

  const url = `${FORECAST_API_URL}?${forecastParameters.toString()}`;
  const rawData = await fetchJson(url, "Could not retrieve live weather data.");

  setWeatherCacheEntry(location, rawData);
  return rawData;
}

function cleanWeatherData(location, rawWeatherData) {
  const rawLocation = rawWeatherData?.location;
  const current = rawWeatherData?.current;
  const forecastday = rawWeatherData?.forecast?.forecastday;

  if (
    !rawLocation ||
    !current ||
    !Array.isArray(forecastday) ||
    forecastday.length === 0
  ) {
    throw new Error("Weather data returned in an unexpected format");
  }

  const forecast = forecastday.map((forecastDay) => {
    const day = forecastDay?.day;

    return {
      date: typeof forecastDay.date === "string" ? forecastDay.date : null,
      condition: getWeatherCondition(day?.condition),
      minTemperatureC: toFiniteNumber(day?.mintemp_c),
      maxTemperatureC: toFiniteNumber(day?.maxtemp_c),
      rainProbabilityPercent: toFiniteNumber(day?.daily_chance_of_rain),
      precipitationMm: toFiniteNumber(day?.totalprecip_mm),
      maxWindSpeedKmh: toFiniteNumber(day?.maxwind_kph)
    };
  });

  return {
    location: {
      city: location.name,
      state: location.admin1 || null,
      country: location.country,
      latitude: location.latitude,
      longitude: location.longitude
    },
    source: {
      provider: "WeatherAPI.com",
      dataType: "Weather forecast model data",
      currentConditionsTime: unixTimestampToISO(current.last_updated_epoch),
      timezone: rawLocation.tz_id || null
    },
    current: {
      temperatureC: toFiniteNumber(current.temp_c),
      feelsLikeC: toFiniteNumber(current.feelslike_c),
      humidityPercent: toFiniteNumber(current.humidity),
      windSpeedKmh: toFiniteNumber(current.wind_kph),
      condition: getWeatherCondition(current.condition),
      precipitationMm: toFiniteNumber(current.precip_mm),
      rainMm: toFiniteNumber(current.precip_mm),
      pressureHpa: toFiniteNumber(current.pressure_mb),
      visibilityMeters: toFiniteNumber(current.vis_km) !== null
        ? Math.round(current.vis_km * 1000)
        : null
    },
    forecast
  };
}

module.exports = {
  findLocation,
  getRawWeather,
  cleanWeatherData
};