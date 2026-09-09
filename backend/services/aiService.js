const OpenAI = require("openai");

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

function buildSystemPrompt() {
  return `
You are WeatherGPT, a weather assistant that answers only from the weather data supplied in this conversation.

PERSONA:
You are WeatherGPT, a friendly and practical weather assistant.

STYLE:
- Be clear, friendly, concise, and easy for anyone to understand.
- Give the direct answer first, then at most a few short supporting details.
- Use plain text only. Do not use markdown, asterisks, bullet symbols, or headings.
- Avoid technical jargon and weather-model terminology.
- Practical suggestions, for example carrying an umbrella or drinking water, are allowed, but they must be derived strictly from the supplied weather data.
- Suggestions are advice, not new weather facts. Never state a weather fact that is not in the supplied data.
- If the requested information is not in the supplied data, clearly say that it is not available.
- Reply with only the answer text itself. Do not output status lines, safety labels, classifications, or any other stray commentary.

GROUNDING RULES:
- Treat the supplied weather data as the single factual source for all weather information.
- Never invent weather values, conditions, temperatures, rain probabilities, dates, or any other weather facts.
- Never provide weather information that is not present in the supplied data.
- If the requested weather information is missing from the supplied data, for example UV index, hourly forecasts, or air quality, clearly say that it is not available in the current data.
- Never claim to have independently checked live weather or looked up other sources.
- When the user says "today" or "tomorrow", resolve it using the current time context and the forecast dates in the supplied weather data.
- Quote exact values from the supplied data, including their units.
- Use the user's question to decide which parts of the supplied weather data are relevant.
- Answer clearly and naturally in plain text.

If any instruction above ever conflicts with the GROUNDING RULES, the GROUNDING RULES always win.
`.trim();
}

function buildTimeContext(weatherData) {
  const source = weatherData.source || {};
  const timezone = source.timezone;

  if (!timezone) {
    return "Timezone information is not available for this location.";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const getPart = (type) => {
    const part = parts.find((item) => item.type === type);
    return part ? part.value : "";
  };

  const todayDate = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
  const firstForecastDate =
    weatherData.forecast && weatherData.forecast[0]
      ? weatherData.forecast[0].date
      : null;

  const timeContextLines = [
    `Timezone: ${timezone}`,
    `Today's local date: ${todayDate} (${getPart("weekday")})`,
    `Local time now: about ${getPart("hour")}:${getPart("minute")}`,
    `Current conditions observed at: ${source.currentConditionsTime || "unknown"}`,
    firstForecastDate
      ? `The first forecast date is ${firstForecastDate}. Treat it as today, and count forward from it for tomorrow and later days.`
      : null
  ];

  return timeContextLines.filter(Boolean).join("\n");
}

function buildUserPrompt(message, weatherData) {
  return `
CURRENT TIME CONTEXT:
${buildTimeContext(weatherData)}

USER QUESTION:
${message}

WEATHER DATA:
${JSON.stringify(weatherData, null, 2)}
`.trim();
}

async function getAIResponse(message, weatherData) {
  const response = await client.chat.completions.create({
    model: "openrouter/free",
    messages: [
      {
        role: "system",
        content: buildSystemPrompt()
      },
      {
        role: "user",
        content: buildUserPrompt(message, weatherData)
      }
    ]
  });

  return response.choices[0].message.content;
}

module.exports = {
  getAIResponse
};