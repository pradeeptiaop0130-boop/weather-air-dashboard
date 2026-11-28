"use strict";

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const TIMEOUT_MS = 10000;

const $ = (id) => document.getElementById(id);
let activeSearch = null; 
let lastPlace = null;

async function getJSON(baseUrl, params, signal) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel);
  if (signal.aborted) cancel();
  try {
    // URLSearchParams safely encodes user input.
    const response = await fetch(`${baseUrl}?${new URLSearchParams(params)}`, { signal: controller.signal });

    if (response.status === 429) throw new Error("Request limit reached. Please wait and try again.");
    if (!response.ok) throw new Error(`The service returned HTTP ${response.status}.`);
    const text = await response.text();
    if (!text.trim()) throw new Error("The service returned an empty response.");
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("The service returned unreadable data.");
    }
  } catch (error) {
    if (timedOut) throw new Error("The request timed out. Check your connection and retry.");
    if (error instanceof TypeError) throw new Error("Could not connect. The network or service may be unavailable.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

async function findCities(name, signal) {
  const data = await getJSON(GEO_URL, { name, count: 5, language: "en", format: "json" }, signal);

  return (data.results || []).filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
}

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const show = (value, unit) => (isNumber(value) ? `${value}${unit ? " " + unit : ""}` : "Not available");

async function getWeather(place, signal) {
  const data = await getJSON(WEATHER_URL, {
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
    timezone: "auto"
  }, signal);
  const c = data.current;
  if (!c || ![c.temperature_2m, c.relative_humidity_2m, c.wind_speed_10m, c.weather_code].some(isNumber)) {
    throw new Error("No current weather data was returned.");
  }
  return data;
}

async function getAir(place, signal) {
  const data = await getJSON(AIR_URL, {
    latitude: place.latitude,
    longitude: place.longitude,
    current: "european_aqi,pm2_5,pm10",
    timezone: "auto"
  }, signal);
  const c = data.current;
  if (!c || ![c.european_aqi, c.pm2_5, c.pm10].some(isNumber)) {
    throw new Error("No current air quality data was returned.");
  }
  return data;
}


function describeWeather(code) {
  const groups = [
    [[0], "Clear sky", "☀️"], [[1], "Mainly clear", "🌤️"], [[2], "Partly cloudy", "⛅"],
    [[3], "Overcast", "☁️"], [[45, 48], "Fog", "🌫️"], [[51, 53, 55], "Drizzle", "🌦️"],
    [[56, 57], "Freezing drizzle", "🌧️"], [[61, 63, 65], "Rain", "🌧️"],
    [[66, 67], "Freezing rain", "🌧️"], [[71, 73, 75, 77], "Snow", "❄️"],
    [[80, 81, 82], "Rain showers", "🌦️"], [[85, 86], "Snow showers", "🌨️"],
    [[95, 96, 99], "Thunderstorm", "⛈️"]
  ];
  const match = groups.find(([codes]) => codes.includes(code));
  return match ? [match[1], match[2]] : ["Conditions not available", "❔"];
}


function describeAqi(value) {
  if (!isNumber(value)) return ["Not available", ""];
  if (value <= 20) return ["Good", "good"];
  if (value <= 40) return ["Fair", "fair"];
  if (value <= 60) return ["Moderate", "moderate"];
  if (value <= 80) return ["Poor", "poor"];
  if (value <= 100) return ["Very poor", "very-poor"];
  return ["Extremely poor", "extreme"];
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function list(rows) {
  const dl = el("dl");
  rows.forEach(([label, value]) => dl.append(el("dt", label), el("dd", value)));
  return dl;
}

const timeNote = (data) =>
  el("small", `Data time: ${String(data.current.time || "unknown").replace("T", " ")} (${data.timezone_abbreviation || "local"})`);

function renderWeather(data) {
  const c = data.current, u = data.current_units || {};
  const [text, icon] = describeWeather(c.weather_code);
  $("weather").replaceChildren(
    el("p", `${icon} ${show(c.temperature_2m, u.temperature_2m)}`, "hero"),
    el("p", text),
    list([
      ["💧 Humidity", show(c.relative_humidity_2m, u.relative_humidity_2m)],
      ["💨 Wind speed", show(c.wind_speed_10m, u.wind_speed_10m)]
    ]),
    timeNote(data)
  );
}

function renderAir(data) {
  const c = data.current, u = data.current_units || {};
  const [label, className] = describeAqi(c.european_aqi);
  const nodes = [
    el("p", isNumber(c.european_aqi) ? String(c.european_aqi) : "Not available", "hero"),
    el("small", "European Air Quality Index (lower is better)"),
    el("p", label, `badge ${className}`)
  ];
  if (isNumber(c.european_aqi)) {
    const meter = el("meter");
    meter.max = 100; 
    meter.value = Math.min(c.european_aqi, 100);
    meter.setAttribute("aria-label", `European AQI ${c.european_aqi}, ${label}`);
    nodes.push(meter);
  }
  nodes.push(list([["PM2.5", show(c.pm2_5, u.pm2_5)], ["PM10", show(c.pm10, u.pm10)]]), timeNote(data));
  $("air").replaceChildren(...nodes);
}

function setStatus(message, isError = false) {
  $("status").textContent = message;
  $("status").className = isError ? "error" : "";
}

function startRequest() {
  if (activeSearch) activeSearch.abort();
  activeSearch = new AbortController();
  return activeSearch.signal;
}

async function loadCard(id, name, request, render, signal) {
  $(id).replaceChildren(el("p", `⏳ Loading ${name}…`));
  try {
    const data = await request;
    if (signal.aborted) return false;
    render(data);
    return true;
  } catch (error) {
    if (!signal.aborted) $(id).replaceChildren(el("p", `⚠️ ${name} is unavailable. ${error.message}`, "error"));
    return false;
  }
}

async function loadDashboard(place, signal) {
  lastPlace = place;
  $("place").textContent = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
  $("dashboard").hidden = false;
  $("retry").disabled = true;
  setStatus("Loading weather and air quality data…");

  const results = await Promise.all([
    loadCard("weather", "Weather", getWeather(place, signal), renderWeather, signal),
    loadCard("air", "Air quality", getAir(place, signal), renderAir, signal)
  ]);
  if (signal.aborted) return;
  $("retry").disabled = false;
  const count = results.filter(Boolean).length;
  if (count === 2) setStatus("Both data sources loaded.");
  else if (count === 1) setStatus("Only one data source loaded. Select Refresh data to retry.", true);
  else setStatus("Neither data source loaded. Check your connection, then select Refresh data.", true);
}

$("search").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("city").value.trim();
  const signal = startRequest();
  $("dashboard").hidden = true; 
  $("matches").replaceChildren();
  if (name.length < 2) return setStatus("Please enter at least 2 characters.", true);
  setStatus("Searching for the city…");
  try {
    const places = await findCities(name, signal);
    if (signal.aborted) return;
    if (!places.length) return setStatus("No matching city found. Check the spelling and try again.", true);

    if (places.length > 1) {
      $("matches").append(el("span", "Not the right place? Choose:"));
      places.forEach((place) => {
        const button = el("button", [place.name, place.admin1, place.country].filter(Boolean).join(", "));
        button.type = "button";
        button.addEventListener("click", () => loadDashboard(place, startRequest()));
        $("matches").append(button);
      });
    }
    await loadDashboard(places[0], signal);
  } catch (error) {
    if (!signal.aborted) setStatus(`City search failed. ${error.message}`, true);
  }
});

$("retry").addEventListener("click", () => {
  if (lastPlace) loadDashboard(lastPlace, startRequest());
});
