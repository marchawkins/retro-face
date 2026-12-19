# Retro Face

A retro-styled Pebble watchface for the Pebble Time 2, written in JavaScript with [Alloy](https://developer.repebble.com/guides/alloy). Its look comes from a Tokyo travel poster: a vermilion time on a cream background, framed by two teal stripes that hold the status details. It started as a copy of [hello-face](https://github.com/marchawkins/hello-face).

<img src="docs/screenshot.png" alt="Retro Face on a Pebble Time 2" width="300">

## Features

- **Big vermilion time** in the [Audiowide](https://fonts.google.com/specimen/Audiowide) font, with the day and date below it in uppercase, evenly spaced
- **Top stripe**: a greeting (GOOD MORNING, GOOD AFTERNOON from noon, GOOD EVENING from 5 PM), then today's step count with a sneaker icon on the left and the battery on the right
- **Bottom stripe**: a weather icon and the current temperature on the left, today's high / low on the right, and a line like "SUNNY · 10% RAIN" with the condition and today's chance of rain or snow, from [Open-Meteo](https://open-meteo.com) (free, no API key)
- **Battery** icon filled in cream, mustard at 40% and lower, and black at 20% and lower, with a lightning bolt while charging
- Thin vermilion lines where the cream meets each teal stripe

## Requirements

- A Pebble Time 2 (emery). The project also builds for the Pebble Round 2 (gabbro), but the layout is designed for emery.
- The [Pebble SDK](https://developer.repebble.com/sdk) and the `pebble` command-line tool
- The Pebble mobile app, with location access allowed for the weather and Health turned on for the step count

## Earlier designs

- [Robot palette](docs/screenshots/robot-audiowide.png): black background, red-orange time, teal and cream text. Its code is on the `design/robot-audiowide` branch.

## Build and install

```bash
pebble build
```

Try it in the emulator:

```bash
pebble install --emulator emery
```

Install it on your watch through the Pebble app's Developer Connection:

```bash
pebble login
pebble install --cloudpebble
```

To use the LAN connection instead, turn on **Use LAN developer connection** in the Pebble app and run `pebble install --phone <phone-ip>`. See [Developer Connection](https://developer.repebble.com/guides/tools-and-resources/developer-connection) for details.

## How it works

| File | Runs on | What it does |
| --- | --- | --- |
| `src/embeddedjs/main.js` | Watch | Draws the face with Poco, reads the step count from Pebble Health, and redraws every minute and on battery changes |
| `src/pkjs/index.js` | Phone | Gets the location, fetches the forecast from Open-Meteo and sends the watch just the numbers it needs |
| `src/c/mdbl.c` | Watch | Starts the Alloy JavaScript engine |

The phone sends six numbers: the temperature, condition code, day or night, today's high and low, and today's chance of precipitation. The watch asks the phone for new weather every 30 minutes, and every minute until the first reading arrives. The last reading is cached, so the face shows it right away on the next launch.

## Credits

- Font: [Audiowide](https://fonts.google.com/specimen/Audiowide) by Astigmatic, under the SIL Open Font License
- Weather data: [Open-Meteo](https://open-meteo.com)

## License

[MIT](LICENSE) © 2026 Marc Hawkins
