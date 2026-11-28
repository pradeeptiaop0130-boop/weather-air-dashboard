# Weather and Air Quality Monitoring Dashboard

**ICT905 Cloud Computing | Assessment 1**

## Project Overview
This web application allows users to search for a city and view its weather conditions and air quality information in one dashboard.

## Technologies and APIs
The application is developed using HTML, CSS and JavaScript. It uses Fetch API to retrieve data and Vercel for cloud hosting.

The project integrates:
- **Weather API:** Open-Meteo
- **Air Quality API:** Open-Meteo
- **Geocoding API:** Open-Meteo

The Geocoding API retrieves city coordinates, which are used to request weather and air quality data.

## How It Works
Users enter a city name, and the application retrieves its coordinates. It then requests data from both main APIs and displays the results in separate dashboard cards. Error handling is included for invalid locations, empty responses, slow requests and API failures.

## Cloud Deployment
The application is deployed on Vercel using static hosting. The browser communicates directly with the external APIs over HTTPS.

**Live Application:** [Insert deployed URL]

**GitHub Repository:** [Insert repository URL]

## Testing and Evidence
Testing includes valid and invalid city searches, API responses, API failures, mobile responsiveness and cloud deployment. Screenshots and actual test results are included as assessment evidence.

## Limitations
The application currently has no database, backend, caching or offline functionality. These could be considered for future improvements.