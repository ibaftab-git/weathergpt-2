const fs = require("node:fs");
const path = require("path");
const { loadEnvFile } = require("node:process");

const envFilePath = path.join(__dirname, "../.env");

if (fs.existsSync(envFilePath)) {
  loadEnvFile(envFilePath);
}

if (!process.env.GROQ_API_KEY) {
  console.error("WeatherGPT could not start: GROQ_API_KEY is missing or empty.");
  console.error("Create a .env file in the project root containing:");
  console.error("GROQ_API_KEY=your_key_here");
  process.exit(1);
}

if (!process.env.WEATHERAPI_API_KEY) {
  console.error("WeatherGPT could not start: WEATHERAPI_API_KEY is missing or empty.");
  console.error("Create a .env file in the project root containing:");
  console.error("WEATHERAPI_API_KEY=your_key_here");
  process.exit(1);
}

const express = require("express");
const {
  findLocation,
  getRawWeather,
  cleanWeatherData
} = require("./services/weatherService");


const { getAIResponse } = require("./services/aiService");
const { generateAlerts } = require("./services/alertService");


const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "../frontend")));

app.get("/hello", (request, response) => {
  const name = request.query.name || "Guest";

  response.send(`Hello, ${name}, from WeatherGPT!`);
});

app.get("/weather", async (request, response) => {
  const city = request.query.city ? request.query.city.trim() : "";

  if (!city) {
    return response.status(400).json({
      error: "Please provide a city, for example: /weather?city=Delhi"
    });
  }

  try {
    const location = await findLocation(city);

    if (!location) {
      return response.status(404).json({
        error: `No location was found for "${city}". Try a more specific city name.`
      });
    }

    const rawWeatherData = await getRawWeather(location);
    const cleanedWeatherData = cleanWeatherData(location, rawWeatherData);
    cleanedWeatherData.alerts = generateAlerts(cleanedWeatherData);

    return response.json(cleanedWeatherData);
  } catch (error) {
    console.error("Weather request failed:", error.message);

    return response.status(502).json({
      error: "Live weather data is temporarily unavailable. Please try again shortly."
    });
  }
});

app.post("/chat", async (request, response) => {
  const message =
    typeof request.body?.message === "string"
      ? request.body.message.trim()
      : "";

  const city =
    typeof request.body?.city === "string"
      ? request.body.city.trim()
      : "";

  if (!message) {
    return response.status(400).json({
      error: "Please provide a message."
    });
  }

  if (!city) {
    return response.status(400).json({
      error: "Please provide a city."
    });
  }

  if (message.length > 500) {
    return response.status(400).json({
      error: "Your message is too long. Please keep it under 500 characters."
    });
  }

  try {
    const location = await findLocation(city);

    if (!location) {
      return response.status(404).json({
        error: `No location was found for "${city}". Try a more specific city name.`
      });
    }

    const rawWeatherData = await getRawWeather(location);
const weatherData = cleanWeatherData(location, rawWeatherData);

const selectedWeatherData = {
  location: weatherData.location,
  current: weatherData.current,
  forecast: weatherData.forecast,
  source: weatherData.source,
  alerts: generateAlerts(weatherData)
};

let answer;

try {
  answer = await getAIResponse(message, selectedWeatherData);
} catch (aiError) {
  console.error("AI request failed:", aiError.message);

  return response.status(502).json({
    error: "The AI assistant is temporarily unavailable. Please try again shortly."
  });
}

    return response.json({
  answer,
  weatherData: selectedWeatherData
});

  } catch (error) {
    console.error("Chat request failed:", error);

    return response.status(502).json({
      error: "Could not retrieve weather data or generate an AI response."
    });
  }
});

app.use((error, request, response, next) => {
  if (error.type === "entity.parse.failed" || error instanceof SyntaxError) {
    return response.status(400).json({
      error: "Invalid JSON in request body."
    });
  }

  console.error("Unexpected server error:", error);

  return response.status(500).json({
    error: "Something went wrong on our end. Please try again."
  });
});

app.listen(PORT, () => {
  console.log(`WeatherGPT server is running at http://localhost:${PORT}`);
});
