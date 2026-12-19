// Fetches the weather from Open-Meteo on the phone and sends the watch only
// the six numbers it draws, so the watch never has to hold the full reply.

function sendWeather(weather) {
  Pebble.sendAppMessage(weather,
    function() { console.log("Weather sent: " + JSON.stringify(weather)); },
    function(e) { console.log("Weather send failed: " + JSON.stringify(e)); });
}

function fetchWeather(latitude, longitude) {
  var url = "https://api.open-meteo.com/v1/forecast" +
    "?latitude=" + latitude + "&longitude=" + longitude +
    "&current=temperature_2m,weather_code,is_day" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&temperature_unit=fahrenheit&timezone=auto&forecast_days=1";
  var xhr = new XMLHttpRequest();
  xhr.onload = function() {
    try {
      var data = JSON.parse(xhr.responseText);
      sendWeather({
        TEMP: Math.round(data.current.temperature_2m),
        CODE: data.current.weather_code,
        IS_DAY: data.current.is_day,
        HIGH: Math.round(data.daily.temperature_2m_max[0]),
        LOW: Math.round(data.daily.temperature_2m_min[0]),
        POP: Math.round(data.daily.precipitation_probability_max[0] || 0)
      });
    } catch (e) {
      console.log("Weather parse error: " + e);
    }
  };
  xhr.onerror = function() { console.log("Weather request failed"); };
  xhr.open("GET", url);
  xhr.send();
}

var fetching = false;

function updateWeather() {
  if (fetching) return;
  fetching = true;
  navigator.geolocation.getCurrentPosition(
    function(pos) {
      fetching = false;
      fetchWeather(pos.coords.latitude.toFixed(3), pos.coords.longitude.toFixed(3));
    },
    function(err) {
      fetching = false;
      console.log("Location error: " + err.message);
    },
    { timeout: 15000, maximumAge: 60000 }
  );
}

// Send the weather when the app starts; the watch asks again every 30 minutes.
Pebble.addEventListener("ready", updateWeather);
Pebble.addEventListener("appmessage", function(e) {
  if (e.payload.REQUEST !== undefined) updateWeather();
});
