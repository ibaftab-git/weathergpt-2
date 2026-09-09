const ALERT_THRESHOLDS = {
  heavyRainMmPerDay: 20,
  rainProbabilityPercent: 70,
  strongWindKmh: 50,
  heatTemperatureC: 40,
  coldTemperatureC: 4
};

const HEAVY_RAIN_CONDITIONS = new Set([
  "Heavy rain",
  "Heavy freezing rain",
  "Violent rain showers"
]);

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function updateMax(current, value) {
  if (!isFiniteNumber(value)) {
    return current;
  }

  return current === null || value > current ? value : current;
}

function updateMin(current, value) {
  if (!isFiniteNumber(value)) {
    return current;
  }

  return current === null || value < current ? value : current;
}

function formatShortDate(dateText) {
  const date = new Date(`${dateText}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return dateText;
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  }).format(date);
}

function formatDates(dates) {
  return dates.map(formatShortDate).join(", ");
}

function generateAlerts(cleanedWeatherData) {
  const forecast = Array.isArray(cleanedWeatherData?.forecast)
    ? cleanedWeatherData.forecast
    : [];

  const triggered = {
    thunderstorm: { dates: [], maxRainProbabilityPercent: null },
    heavy_rain: { dates: [], maxPrecipitationMm: null },
    snow: { dates: [] },
    strong_wind: { dates: [], maxWindSpeedKmh: null },
    heat: { dates: [], maxTemperatureC: null },
    cold: { dates: [], minTemperatureC: null },
    rain_likely: { dates: [], maxRainProbabilityPercent: null }
  };

  for (const day of forecast) {
    if (!day || !day.date) {
      continue;
    }

    const condition = typeof day.condition === "string" ? day.condition : "";
    const isThunderstorm = condition.startsWith("Thunderstorm");
    const isHeavyRain =
      HEAVY_RAIN_CONDITIONS.has(condition) ||
      (isFiniteNumber(day.precipitationMm) &&
        day.precipitationMm >= ALERT_THRESHOLDS.heavyRainMmPerDay);
    const isSnow = condition.toLowerCase().includes("snow");
    const isStrongWind =
      isFiniteNumber(day.maxWindSpeedKmh) &&
      day.maxWindSpeedKmh >= ALERT_THRESHOLDS.strongWindKmh;
    const isHeat =
      isFiniteNumber(day.maxTemperatureC) &&
      day.maxTemperatureC >= ALERT_THRESHOLDS.heatTemperatureC;
    const isCold =
      isFiniteNumber(day.minTemperatureC) &&
      day.minTemperatureC <= ALERT_THRESHOLDS.coldTemperatureC;
    const isRainLikely =
      isFiniteNumber(day.rainProbabilityPercent) &&
      day.rainProbabilityPercent >= ALERT_THRESHOLDS.rainProbabilityPercent;

    if (isThunderstorm) {
      triggered.thunderstorm.dates.push(day.date);
      triggered.thunderstorm.maxRainProbabilityPercent = updateMax(
        triggered.thunderstorm.maxRainProbabilityPercent,
        day.rainProbabilityPercent
      );
    }

    if (isHeavyRain) {
      triggered.heavy_rain.dates.push(day.date);
      triggered.heavy_rain.maxPrecipitationMm = updateMax(
        triggered.heavy_rain.maxPrecipitationMm,
        day.precipitationMm
      );
    }

    if (isSnow) {
      triggered.snow.dates.push(day.date);
    }

    if (isStrongWind) {
      triggered.strong_wind.dates.push(day.date);
      triggered.strong_wind.maxWindSpeedKmh = updateMax(
        triggered.strong_wind.maxWindSpeedKmh,
        day.maxWindSpeedKmh
      );
    }

    if (isHeat) {
      triggered.heat.dates.push(day.date);
      triggered.heat.maxTemperatureC = updateMax(
        triggered.heat.maxTemperatureC,
        day.maxTemperatureC
      );
    }

    if (isCold) {
      triggered.cold.dates.push(day.date);
      triggered.cold.minTemperatureC = updateMin(
        triggered.cold.minTemperatureC,
        day.minTemperatureC
      );
    }

    if (isRainLikely) {
      triggered.rain_likely.dates.push(day.date);
      triggered.rain_likely.maxRainProbabilityPercent = updateMax(
        triggered.rain_likely.maxRainProbabilityPercent,
        day.rainProbabilityPercent
      );
    }
  }

  const alerts = [];

  if (triggered.thunderstorm.dates.length > 0) {
    const { dates, maxRainProbabilityPercent } = triggered.thunderstorm;

    alerts.push({
      type: "thunderstorm",
      severity: "warning",
      title: "Thunderstorm alert",
      message: `Thunderstorms expected on ${formatDates(dates)}${
        isFiniteNumber(maxRainProbabilityPercent)
          ? ` (rain chance up to ${maxRainProbabilityPercent}%)`
          : ""
      }.`
    });
  }

  if (triggered.heavy_rain.dates.length > 0) {
    const { dates, maxPrecipitationMm } = triggered.heavy_rain;

    alerts.push({
      type: "heavy_rain",
      severity: "warning",
      title: "Heavy rain alert",
      message: `Heavy rain expected on ${formatDates(dates)}${
        isFiniteNumber(maxPrecipitationMm)
          ? ` (up to ${maxPrecipitationMm} mm per day)`
          : ""
      }.`
    });
  }

  if (triggered.snow.dates.length > 0) {
    alerts.push({
      type: "snow",
      severity: "warning",
      title: "Snow alert",
      message: `Snow expected on ${formatDates(triggered.snow.dates)}.`
    });
  }

  if (triggered.strong_wind.dates.length > 0) {
    const { dates, maxWindSpeedKmh } = triggered.strong_wind;

    alerts.push({
      type: "strong_wind",
      severity: "warning",
      title: "Strong wind alert",
      message: `Strong winds expected on ${formatDates(dates)}${
        isFiniteNumber(maxWindSpeedKmh)
          ? ` (up to ${Math.round(maxWindSpeedKmh)} km/h)`
          : ""
      }.`
    });
  }

  if (triggered.heat.dates.length > 0) {
    const { dates, maxTemperatureC } = triggered.heat;

    alerts.push({
      type: "heat",
      severity: "warning",
      title: "Heat alert",
      message: `Very hot weather expected on ${formatDates(dates)}${
        isFiniteNumber(maxTemperatureC)
          ? `, with highs up to ${Math.round(maxTemperatureC)}°C`
          : ""
      }.`
    });
  }

  if (triggered.cold.dates.length > 0) {
    const { dates, minTemperatureC } = triggered.cold;

    alerts.push({
      type: "cold",
      severity: "warning",
      title: "Cold alert",
      message: `Very cold weather expected on ${formatDates(dates)}${
        isFiniteNumber(minTemperatureC)
          ? `, with lows down to ${Math.round(minTemperatureC)}°C`
          : ""
      }.`
    });
  }

  if (triggered.rain_likely.dates.length > 0) {
    const { dates, maxRainProbabilityPercent } = triggered.rain_likely;

    alerts.push({
      type: "rain_likely",
      severity: "watch",
      title: "Rain watch",
      message: `High chance of rain on ${formatDates(dates)}${
        isFiniteNumber(maxRainProbabilityPercent)
          ? ` (up to ${maxRainProbabilityPercent}%)`
          : ""
      }.`
    });
  }

  const severityOrder = { warning: 0, watch: 1 };

  alerts.sort(
    (a, b) =>
      (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9)
  );

  return alerts;
}

module.exports = {
  generateAlerts
};