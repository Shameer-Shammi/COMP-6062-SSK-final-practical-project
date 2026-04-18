/// Lookup table mapping WMO weather codes to readable descriptions
/// The Open-Meteo API returns weather conditions as WMO code numbers, not text.
/// For example, code 61 means "Light Rain" but the API only returns 61.
/// This table maps each code number to a readable description.
/// The full WMO code table is documented at:
/// https://open-meteo.com/en/docs#weathervariables
/// under the section "WMO Weather interpretation codes (WW)"
const ssk_weatherDescriptions = {
  0:  'Clear Sky',
  1:  'Mainly Clear',  2: 'Partly Cloudy',  3: 'Overcast',
  45: 'Foggy',        48: 'Icy Fog',
  51: 'Light Drizzle', 53: 'Drizzle',       55: 'Heavy Drizzle',
  61: 'Light Rain',   63: 'Rain',           65: 'Heavy Rain',
  71: 'Light Snow',   73: 'Snow',           75: 'Heavy Snow',
  80: 'Rain Showers', 81: 'Heavy Showers',  82: 'Violent Showers',
  95: 'Thunderstorm', 96: 'Thunderstorm w/ Hail',
};

/// Create the Vue app and mount it to #ssk_app in index.html
const ssk_app = Vue.createApp({

  /// data() holds all reactive properties for the app
  /// Any change to these values automatically updates the HTML
  data() {
    return {
      /// User Profile
      user:        null,
      userLoading: false,
      userError:   '',

      /// Weather — default location is London, Ontario, Canada
      weather:         null,
      weatherLoading:  false,
      weatherError:    '',
      weatherCity:     'London',
      weatherProvince: 'Ontario',
      weatherCountry:  'Canada',

      /// Dictionary
      definition:  null,
      dictWord:    '',
      dictLoading: false,
      dictError:   '',
    };
  },

  /// Computed properties are derived from data properties
  /// They recalculate automatically when their dependencies change
  computed: {

    /// Combines first and last name into a single full name string
    fullName() {
      if (!this.user) return '';
      return this.user.firstName + ' ' + this.user.lastName;
    },

  },

  /// Methods are functions triggered by user events or called internally
  methods: {

    /// ── RANDOM USER ──────────────────────────────────────────────
    /// Fetches a random user profile from the randomuser.me API
    /// Runs on page load via created() and when the button is clicked
    /// API: https://randomuser.me/api/
    fetchUser() {
      this.userLoading = true;
      this.userError   = '';

      fetch('https://randomuser.me/api/')
        .then(response => {
          /// response.ok is true for status codes 200-299
          if (response.ok) {
            return response.json();
          } else {
            console.log('An error occurred loading the user. Please try again.');
          }
        })
        .then(data => {
          /// The API returns a results array — we use the first item
          const result = data.results[0];

          /// Map the API response fields to our own data structure
          this.user = {
            firstName: result.name.first,
            lastName:  result.name.last,
            age:       result.dob.age,
            avatar:    result.picture.large,
          };

          this.userLoading = false;
        })
        .catch(error => {
          /// catch() handles network errors or any thrown errors in the chain
          this.userError   = 'An error occurred. Please try again.';
          this.userLoading = false;
          console.log('Total Failure - User:', error);
        });
    },

    /// ── WEATHER ──────────────────────────────────────────────────
    /// Fetches weather for the entered city, province and country
    /// Uses two chained API calls:
    ///
    /// Step 1 — Nominatim geocoding API:
    ///   Converts the city, province and country text into coordinates.
    ///   All three inputs are combined into one query string.
    ///   API: https://nominatim.openstreetmap.org/search
    ///
    /// Step 2 — Open-Meteo forecast API:
    ///   Uses the returned latitude and longitude to fetch hourly weather.
    ///   Index [0] from each hourly array gives the current reading.
    ///   API: https://api.open-meteo.com/v1/forecast
    fetchWeather() {
      this.weatherLoading = true;
      this.weatherError   = '';
      this.weather        = null;

      const city     = this.weatherCity;
      const province = this.weatherProvince;
      const country  = this.weatherCountry;

      /// Combine all three inputs into a single location query
      /// e.g. "London Ontario Canada"
      const query = city + ' ' + province + ' ' + country;

      /// Build the geocoding URL — city, province and country are joined into
      /// one query string so Nominatim can find the exact location
      /// Query parameters: q = location, format = response type, limit = max results
      const geoUrl = 'https://nominatim.openstreetmap.org/search'
        + '?addressdetails=1'
        + '&q='      + query
        + '&format=jsonv2'
        + '&limit=1';

      fetch(geoUrl)
        .then(response => {
          if (response.ok) {
            return response.json();
          } else {
            console.log('An error occurred with geocoding. Please try again.');
          }
        })
        .then(geoData => {
          /// If no results were returned the location was not recognised
          if (!geoData || geoData.length === 0) {
            this.weatherError   = 'Location "' + query + '" not found. Check your inputs.';
            this.weatherLoading = false;
            return;
          }

          /// Extract coordinates from the first result
          const lat = geoData[0].lat;
          const lon = geoData[0].lon;

          /// Build the weather forecast URL using the coordinates from Nominatim
          /// Query parameters: latitude/longitude = location, hourly = data fields to return,
          /// wind_speed_unit and temperature_unit = units for the returned values
          const weatherUrl = 'https://api.open-meteo.com/v1/forecast'
            + '?latitude='  + lat
            + '&longitude=' + lon
            + '&hourly=temperature_2m,weather_code,wind_speed_10m'
            + '&wind_speed_unit=kmh'
            + '&temperature_unit=celsius';

          /// Return the fetch so it chains into the next .then()
          return fetch(weatherUrl);
        })
        .then(response => {
          if (response.ok) {
            return response.json();
          } else {
            console.log('An error occurred fetching weather. Please try again.');
          }
        })
        .then(weatherData => {
          if (!weatherData) return;

          /// hourly returns arrays of values for each hour of the day
          /// Index [0] gives the first (most current) reading
          const hourly = weatherData.hourly;
          const code   = hourly.weather_code[0];

          /// Look up the weather code in the descriptions table
          /// The ?? operator returns 'Unknown' if the code is not in the table
          this.weather = {
            temperature: hourly.temperature_2m[0] + '\u00b0C',
            wind:        hourly.wind_speed_10m[0] + ' km/h',
            description: ssk_weatherDescriptions[code] ?? 'Unknown',
          };

          this.weatherLoading = false;
        })
        .catch(error => {
          this.weatherError   = 'An error occurred. Please try again.';
          this.weatherLoading = false;
          console.log('Total Failure - Weather:', error);
        });
    },

    /// ── DICTIONARY ───────────────────────────────────────────────
    /// Fetches the definition of the word entered in the input field
    /// API: https://api.dictionaryapi.dev/api/v2/entries/en/{word}
    fetchDefinition() {
      const word = this.dictWord;

      /// Validate that the user has entered a word before making the request
      if (!word) {
        this.dictError = 'Please enter a word to define.';
        return;
      }

      this.dictLoading = true;
      this.dictError   = '';
      this.definition  = null;

      /// Append the word to the API endpoint URL
      fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + word)
        .then(response => {
          if (response.ok) {
            return response.json();
          } else {
            console.log('An error occurred. No definition found for "' + word + '".');
            this.dictError   = 'No definition found for "' + word + '". Try another word.';
            this.dictLoading = false;
          }
        })
        .then(data => {
          if (!data) return;

          /// The API returns an array of entries — use the first entry
          const entry = data[0];

          /// Navigate into the nested meanings and definitions arrays
          const firstMeaning    = entry.meanings[0];
          const firstDefinition = firstMeaning.definitions[0].definition;

          /// phonetic may not exist on every word — ?? returns empty string as fallback
          const phonetic = entry.phonetic ?? '';

          this.definition = {
            word:       entry.word,
            phonetic:   phonetic,
            definition: firstDefinition ?? 'No definition available.',
          };

          this.dictLoading = false;
        })
        .catch(error => {
          this.dictError   = 'No definition found for "' + word + '". Try another word.';
          this.dictLoading = false;
          console.log('Total Failure - Dictionary:', error);
        });
    },

  },

  /// created() is a Vue lifecycle hook
  /// It runs automatically once the app is set up, before the page renders
  /// Used here to pre-load the user profile and default weather on page load
  created() {
    this.fetchUser();
    this.fetchWeather();
  },

});

/// Attach the Vue app to the element with id="ssk_app" in index.html
ssk_app.mount('#ssk_app');
