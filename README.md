# Retro Face

A retro-styled Pebble watchface for the Pebble Time 2, written in JavaScript with [Alloy](https://developer.repebble.com/guides/alloy). It started as a copy of [hello-face](https://github.com/marchawkins/hello-face) and keeps its weather and battery features; the retro look is still to come.

<img src="docs/screenshot.png" alt="Retro Face on a Pebble Time 2" width="300">

## Features

- **Big time** that fills nearly the full width of the screen
- **Full date**, like "Saturday, Dec 19"
- **Weather** in the top left: a condition icon and the current temperature in °F, from [Open-Meteo](https://open-meteo.com) (free, no API key)
- **Battery** in the top right: the percentage and an icon that's green above 40%, yellow from 21 to 40%, and red at 20% or below, with a lightning bolt while charging
- White on black by default (set `INVERTED` in `src/embeddedjs/main.js` to change it)

## Requirements

- A Pebble Time 2 (emery). The project also builds for the Pebble Round 2 (gabbro), but the layout is designed for emery.
- The [Pebble SDK](https://developer.repebble.com/sdk) and the `pebble` command-line tool
- The Pebble mobile app, with location access allowed for the weather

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
| `src/embeddedjs/main.js` | Watch | Draws the face with Poco and redraws every minute and on battery changes |
| `src/pkjs/index.js` | Phone | Gets the location, fetches the forecast from Open-Meteo and sends the watch just the numbers it needs |
| `src/c/mdbl.c` | Watch | Starts the Alloy JavaScript engine |

The watch asks the phone for new weather every 30 minutes, and every minute until the first reading arrives. The last reading is cached, so the face shows it right away on the next launch.

## Credits

- Time font: [Noto Sans](https://fonts.google.com/noto/specimen/Noto+Sans) Bold, under the SIL Open Font License
- Weather data: [Open-Meteo](https://open-meteo.com)

## License

[MIT](LICENSE) © 2026 Marc Hawkins
