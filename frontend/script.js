const weatherForm = document.querySelector("#weather-form");
const cityInput = document.querySelector("#city-input");
const submitButton = weatherForm.querySelector("button");
const statusMessage = document.querySelector("#status-message");
const locationTitle = document.querySelector("#location-title");
const currentCondition = document.querySelector("#current-condition");
const currentTemperature = document.querySelector("#current-temperature");
const feelsLike = document.querySelector("#feels-like");
const humidity = document.querySelector("#humidity");
const windSpeed = document.querySelector("#wind-speed");
const visibility = document.querySelector("#visibility");
const sourceLabel = document.querySelector("#source-label");
const forecastList = document.querySelector("#forecast-list");
const alertsList = document.querySelector("#alerts-list");

const CONDITION_EMOJIS = [
  { match: "thunderstorm", icon: "⛈️" },
  { match: "freezing", icon: "🌧️" },
  { match: "snow", icon: "🌨️" },
  { match: "drizzle", icon: "🌦️" },
  { match: "rain", icon: "🌧️" },
  { match: "shower", icon: "🌧️" },
  { match: "fog", icon: "🌫️" },
  { match: "clear", icon: "☀️" },
  { match: "partly cloudy", icon: "⛅" },
  { match: "cloud", icon: "☁️" }
];

const DEFAULT_CONDITION_EMOJI = "🌡️";

function getConditionEmoji(condition) {
  const text = String(condition || "").toLowerCase();

  const found = CONDITION_EMOJIS.find((item) => text.includes(item.match));

  return found ? found.icon : DEFAULT_CONDITION_EMOJI;
}

async function readJsonOrThrow(response, fallbackMessage) {
  try {
    return await response.json();
  } catch (error) {
    throw new Error(fallbackMessage);
  }
}

function formatNumber(value, unit) {
  if (!Number.isFinite(value)) {
    return "Not available";
  }

  return `${Math.round(value)}${unit}`;
}

function formatVisibility(value) {
  if (!Number.isFinite(value)) {
    return "Not available";
  }

  return `${(value / 1000).toFixed(1)} km`;
}

function formatDate(dateText) {
  const date = new Date(`${dateText}T00:00:00Z`);

  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  }).format(date);
}

function createForecastCard(day) {
  const card = document.createElement("article");
  const date = document.createElement("p");
  const condition = document.createElement("p");
  const temperature = document.createElement("p");
  const rainChance = document.createElement("p");

  card.className = "forecast-day";
  date.className = "forecast-date";
  condition.className = "forecast-condition";
  temperature.className = "forecast-temperature";
  rainChance.className = "forecast-extra";

  const conditionIcon = document.createElement("span");
  conditionIcon.className = "condition-emoji";
  conditionIcon.setAttribute("aria-hidden", "true");
  conditionIcon.textContent = getConditionEmoji(day.condition);

  date.textContent = formatDate(day.date);
  condition.append(conditionIcon, ` ${day.condition}`);
  temperature.textContent = `${formatNumber(day.maxTemperatureC, "°")} / ${formatNumber(
    day.minTemperatureC,
    "°"
  )}`;
  rainChance.textContent = `Rain chance: ${formatNumber(day.rainProbabilityPercent, "%")}`;

  card.append(date, condition, temperature, rainChance);
  return card;
}

function renderWeather(weatherData) {
  const { location, source, current, forecast } = weatherData;
  const locationSuffix = location.state || location.country;

  locationTitle.textContent = `${location.city}, ${locationSuffix}`;
  currentCondition.replaceChildren();

  const currentIcon = document.createElement("span");
  currentIcon.className = "condition-emoji condition-emoji-large";
  currentIcon.setAttribute("aria-hidden", "true");
  currentIcon.textContent = getConditionEmoji(current.condition);
  currentCondition.append(currentIcon, ` ${current.condition}`);
  currentTemperature.textContent = formatNumber(current.temperatureC, "");
  feelsLike.textContent = formatNumber(current.feelsLikeC, " °C");
  humidity.textContent = formatNumber(current.humidityPercent, "%");
  windSpeed.textContent = formatNumber(current.windSpeedKmh, " km/h");
  visibility.textContent = formatVisibility(current.visibilityMeters);
  sourceLabel.textContent = `${source.provider} • Conditions time: ${source.currentConditionsTime} (${source.timezone})`;

  forecastList.replaceChildren();
  forecast.forEach((day) => {
    forecastList.append(createForecastCard(day));
  });

  renderAlerts(weatherData.alerts);
}

function createAlertCard(alert) {
  const card = document.createElement("article");
  const title = document.createElement("p");
  const message = document.createElement("p");

  card.className = `alert-card alert-${alert.severity}`;
  title.className = "alert-title";
  message.className = "alert-message";

  title.textContent = `${alert.severity === "warning" ? "⚠️" : "ℹ️"} ${alert.title}`;
  message.textContent = alert.message;

  card.append(title, message);
  return card;
}

function renderAlerts(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "no-alerts";
    emptyMessage.textContent = "No active weather alerts for this location.";
    alertsList.replaceChildren(emptyMessage);
    return;
  }

  alertsList.replaceChildren();
  alerts.forEach((alert) => {
    alertsList.append(createAlertCard(alert));
  });
}

function setStatus(element, text, isError) {
  element.textContent = text;
  element.classList.toggle("error", Boolean(isError));
}

async function loadWeather(city) {
  setStatus(statusMessage, `Loading live weather for ${city}...`, false);
  statusMessage.classList.add("loading");
  submitButton.disabled = true;

  try {
    const weatherResponse = await fetch(`/weather?city=${encodeURIComponent(city)}`);
    const weatherData = await readJsonOrThrow(
      weatherResponse,
      "Could not load weather data. Please try again shortly."
    );

    if (!weatherResponse.ok) {
      throw new Error(weatherData.error || "Could not load weather data.");
    }

    renderWeather(weatherData);
    setStatus(statusMessage, `Showing live weather for ${weatherData.location.city}.`, false);
  } catch (error) {
    setStatus(statusMessage, error.message, true);
  } finally {
    statusMessage.classList.remove("loading");
    submitButton.disabled = false;
  }
}

weatherForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const city = cityInput.value.trim();

  if (!city) {
    statusMessage.textContent = "Please enter a city name.";
    return;
  }

  loadWeather(city);
});

const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const chatMessages = document.querySelector("#chat-messages");
const chatStatus = document.querySelector("#chat-status");
const chatSubmitButton = chatForm.querySelector("button");

function addChatMessage(role, message) {
  const messageElement = document.createElement("div");
  const labelElement = document.createElement("strong");
  const textElement = document.createElement("p");

  messageElement.className = `chat-message ${
    role === "user" ? "user-message" : "assistant-message"
  }`;

  labelElement.textContent = role === "user" ? "You" : "WeatherGPT";
  textElement.textContent = message;

  messageElement.append(labelElement, textElement);
  chatMessages.append(messageElement);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function sendChatMessage(message, city) {
  setStatus(chatStatus, "WeatherGPT is thinking...", false);
  chatStatus.classList.add("loading");
  chatSubmitButton.disabled = true;
  chatInput.disabled = true;

  try {
    const chatResponse = await fetch("/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
  message,
  city: cityInput.value.trim()
  })
    });

    const chatData = await readJsonOrThrow(
      chatResponse,
      "Could not get an AI response. Please try again shortly."
    );

    if (!chatResponse.ok) {
      throw new Error(chatData.error || "Could not get an AI response.");
    }

    addChatMessage("assistant", chatData.answer);
    setStatus(chatStatus, "", false);
  } catch (error) {
    setStatus(chatStatus, error.message, true);
  } finally {
    chatStatus.classList.remove("loading");
    chatSubmitButton.disabled = false;
    chatInput.disabled = false;
    chatInput.focus();
  }
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const message = chatInput.value.trim();

  if (!message) {
    return;
  }

  const city = cityInput.value.trim();

  if (!city) {
    setStatus(chatStatus, "Please enter a city name first.", true);
    return;
  }

  addChatMessage("user", message);
  chatInput.value = "";

  sendChatMessage(message, city);
});