# WeatherGPT

Hackathon MVP for conversational weather forecasts, clear explanations, and links to official alerts.

## Status

Milestones 1-15 complete: live weather data, frontend, grounded AI chat, weather alerts, assistant persona, graceful error handling, and a polished responsive UI.

## Deployment (Render)

The app is a single Node.js/Express service that serves both the API and the
static frontend, so it deploys to Render with no architecture changes.

1. Push this repository to GitHub (`.env` must never be committed — it is
   already listed in `.gitignore`).
2. In Render, create a new **Web Service** and connect the GitHub repo.
3. Set the **Root Directory** to `weathergpt` if the repository root contains
   this folder.
4. Configure the service:
   - Runtime: **Node**
   - Build command: `npm install`
   - Start command: `npm start`
5. Add the environment variables:
   - `GROQ_API_KEY` = your Groq API key (stored as a Render secret;
     never in git, never in the frontend)
   - `WEATHERAPI_API_KEY` = your WeatherAPI.com API key (stored as a
     Render secret; never in git, never in the frontend)
6. Deploy. Render injects `PORT` automatically; the app reads
   `process.env.PORT` and serves over public HTTPS.

### Post-deployment checks

- Open the public URL: the WeatherGPT UI should load.
- `GET /hello?name=Test` should return a greeting (also usable as a
  health-check endpoint).
- `GET /weather?city=Delhi` should return live weather with alerts.
- `POST /chat` with a question should return a grounded AI answer.
- Confirm the browser network tab never exposes `GROQ_API_KEY`.

Rollback: use the Render dashboard "Roll back" action to redeploy the
previous commit, or `git revert` and push.
