import Poco from "commodetto/Poco";
import Battery from "embedded:sensor/Battery";
import Message from "pebble/message";
import Health from "pebble/health";
import parseBMF from "commodetto/parseBMF";
import parseRLE from "commodetto/parseRLE";

let render = new Poco(screen);

// Custom fonts, built from assets/GermaniaOne-Regular.ttf by manifest.json.
function getFont(name, size) {
	const font = parseBMF(new Resource(`${name}-${size}.fnt`));
	font.bitmap = parseRLE(new Resource(`${name}-${size}-alpha.bm4`));
	return font;
}

const FONT = "Audiowide-Regular";
// Audiowide is wide: 52 px fits "12:59" and 24 px fits "WEDNESDAY".
const timeFont = getFont(FONT, 52);
const dateFont = getFont(FONT, 24);
const black = render.makeColor(0, 0, 0);
const white = render.makeColor(255, 255, 255);
// Retro robot-poster palette, nearest Pebble colors, on near-black ink:
// red-orange time, teal day name, cream for everything else, mustard accents.
const redOrange = render.makeColor(255, 85, 0);	// Orange (~#E8553A)
const teal = render.makeColor(85, 170, 170);	// Cadet Blue (~#3E9A9A)
const mustard = render.makeColor(255, 170, 0);	// Chrome Yellow (~#F2B632)
const cream = render.makeColor(255, 255, 170);	// Pastel Yellow
const fg = cream;
const bg = black;
const red = render.makeColor(255, 0, 0);
const green = teal;	// battery fill when healthy
// Shared by the battery percentage and the temperature so the two corners match.
const statusFont = getFont(FONT, 18);
const sunColor = render.makeColor(255, 170, 0);
const yellow = mustard;
const cloudColor = render.makeColor(170, 170, 170);
const rainColor = render.makeColor(0, 85, 255);
const snowColor = render.makeColor(85, 170, 255);

const DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN",
	"JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
// Audiowide's line box is 1.275 em tall: 0.29 em of it sits above the
// capitals and digits, and 0.285 em below the baseline for descenders.
// Trim those so the visible ink is what gets centered.
const capTop = font => Math.round(font.height * 0.29 / 1.275);
const descent = font => Math.round(font.height * 0.285 / 1.275);
const LINE_GAP = 6;	// between the day name and the date
// Between the time and the day name: the same clear space as between the
// day and the date.
const GAP = LINE_GAP + capTop(dateFont);

// Battery icon geometry (emery, 200x228).
const BATT_W = 24;
const BATT_H = 12;
const BATT_NUB_W = 2;
const BATT_NUB_H = 6;
const BATT_MARGIN = 8;
const BATT_LOW = 20;	// red at or below
const BATT_MID = 40;	// yellow at or below, green above
const BOLT_W = 7;
const BOLT_H = 12;

let batteryState = { percent: 100, charging: false };

const battery = new Battery({
	onSample() {
		batteryState = this.sample();
		draw();
	}
});
batteryState = battery.sample();

// Today's step count from Pebble Health, re-read every minute.
let steps = null;

function readSteps() {
	try {
		steps = Health.metric.get("step count") | 0;
	} catch (e) {
		steps = null;
	}
}
readSteps();

// Pixel-art sneaker drawn left of the step count: '#' is the shoe
// (foreground), 'r' the mustard sole, '.' is left as background (the gaps
// in the upper read as laces).
const SNEAKER = [
	".######.............",
	".#######............",
	".########...........",
	".#######.##.........",
	".#########.##.......",
	".###########.##.....",
	".################...",
	".#################..",
	".##################.",
	"####################",
	"rrrrrrrrrrrrrrrrrrrr",
	".rrrrrrrrrrrrrrrrrr.",
];
const SNEAKER_W = SNEAKER[0].length;
const SNEAKER_H = SNEAKER.length;

function drawPixelArt(art, x, y, colors) {
	art.forEach((row, dy) => {
		for (let i = 0; i < row.length;) {
			const c = row[i];
			let j = i + 1;
			while (j < row.length && row[j] === c) j++;
			if (c !== ".") render.fillRectangle(colors[c], x + i, y + dy, j - i, 1);
			i = j;
		}
	});
}

// "8432" -> "8,432"
const withCommas = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// Weather: the phone fetches Open-Meteo and sends just five numbers, every 30 minutes.
const WEATHER_KEY = "weather";
const WEATHER_MARGIN = 8;
const ICON_SIZE = 20;

let weather = null;
try {
	weather = JSON.parse(localStorage.getItem(WEATHER_KEY));
} catch {
	weather = null;
}

const weatherMessage = new Message({
	keys: ["REQUEST", "TEMP", "CODE", "IS_DAY", "HIGH", "LOW"],
	onReadable() {
		const msg = this.read();
		if (!msg.has("TEMP")) return;
		weather = {
			temp: msg.get("TEMP"),
			code: msg.get("CODE"),
			day: msg.get("IS_DAY") === 1,
			high: msg.get("HIGH"),
			low: msg.get("LOW")
		};
		localStorage.setItem(WEATHER_KEY, JSON.stringify(weather));
		console.log(`Weather: ${weather.temp}F code ${weather.code} H${weather.high} L${weather.low}`);
		draw();
	}
});

// Asks the phone for fresh weather. The phone sends it unasked when the app starts.
function requestWeather() {
	try {
		weatherMessage.write(new Map([["REQUEST", 1]]));
	} catch (e) {
		console.log("Weather request not sent: " + e);
	}
}

// Filled circle drawn as horizontal spans (Poco has no circle primitive).
function fillCircle(color, cx, cy, r) {
	for (let dy = -r; dy <= r; dy++) {
		const half = Math.sqrt(r * r - dy * dy) | 0;
		render.fillRectangle(color, cx - half, cy + dy, half * 2 + 1, 1);
	}
}

function drawSun(x, y, r) {
	fillCircle(sunColor, x, y, r);
	const ray = r + 3;
	render.fillRectangle(sunColor, x - 1, y - ray - 1, 2, 3);
	render.fillRectangle(sunColor, x - 1, y + ray - 1, 2, 3);
	render.fillRectangle(sunColor, x - ray - 1, y - 1, 3, 2);
	render.fillRectangle(sunColor, x + ray - 1, y - 1, 3, 2);
}

function drawMoon(x, y, r) {
	fillCircle(sunColor, x, y, r);
	fillCircle(bg, x + 3, y - 2, r - 1);
}

// Cloud filling the lower part of the icon box.
function drawCloud(x, y, color) {
	fillCircle(color, x + 7, y + 11, 4);
	fillCircle(color, x + 12, y + 9, 5);
	render.fillRectangle(color, x + 3, y + 11, 15, 4);
}

function drawWeatherIcon(code, day, x, y) {
	const cx = x + ICON_SIZE / 2, cy = y + ICON_SIZE / 2;
	const sky = day ? drawSun : drawMoon;
	if (code === 0) {
		sky(cx, cy, 5);
	} else if (code <= 2) {
		sky(x + 13, y + 6, 4);
		drawCloud(x - 1, y + 3, cloudColor);
	} else if (code === 3) {
		drawCloud(x, y, cloudColor);
	} else if (code <= 48) {
		for (let i = 0; i < 4; i++)
			render.fillRectangle(cloudColor, x + 2 + (i & 1) * 2, y + 4 + i * 4, 14, 2);
	} else if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
		drawCloud(x, y - 4, cloudColor);
		for (let i = 0; i < 3; i++)
			render.fillRectangle(snowColor, x + 4 + i * 5, y + 15 + (i & 1) * 2, 2, 2);
	} else if (code >= 95) {
		drawCloud(x, y - 4, cloudColor);
		render.fillRectangle(sunColor, x + 9, y + 12, 3, 3);
		render.fillRectangle(sunColor, x + 7, y + 15, 3, 3);
		render.fillRectangle(sunColor, x + 9, y + 18, 2, 2);
	} else {
		// Drizzle, rain and showers.
		drawCloud(x, y - 4, cloudColor);
		for (let i = 0; i < 3; i++)
			render.fillRectangle(rainColor, x + 5 + i * 5, y + 14 + (i & 1) * 2, 2, 4);
	}
}

// Weather in the top-left corner: icon and current temperature, mirroring
// the battery in the top-right.
function drawWeather() {
	const x = WEATHER_MARGIN, y = WEATHER_MARGIN;
	if (!weather) {
		render.drawText("--°", statusFont, fg, x, y);
		return;
	}
	drawWeatherIcon(weather.code, weather.day, x, y + ((statusFont.height - ICON_SIZE) / 2 | 0));
	render.drawText(`${weather.temp}°`, statusFont, fg, x + ICON_SIZE + 4, y);
}

// 7x12 lightning bolt, top right to bottom left.
function drawBolt(x, y) {
	render.fillRectangle(yellow, x + 4, y, 3, 2);
	render.fillRectangle(yellow, x + 3, y + 2, 3, 2);
	render.fillRectangle(yellow, x + 2, y + 4, 3, 1);
	render.fillRectangle(yellow, x + 1, y + 5, 6, 2);
	render.fillRectangle(yellow, x + 3, y + 7, 3, 1);
	render.fillRectangle(yellow, x + 2, y + 8, 3, 2);
	render.fillRectangle(yellow, x + 1, y + 10, 2, 2);
}

// Battery icon in the top-right corner with the percentage to its left.
function drawBattery() {
	const { percent, charging } = batteryState;
	const x = render.width - BATT_MARGIN - BATT_NUB_W - BATT_W;
	const y = BATT_MARGIN + ((statusFont.height - BATT_H) / 2 | 0);

	// Outline (2px) and nub.
	render.fillRectangle(fg, x, y, BATT_W, BATT_H);
	render.fillRectangle(bg, x + 2, y + 2, BATT_W - 4, BATT_H - 4);
	render.fillRectangle(fg, x + BATT_W, y + (BATT_H - BATT_NUB_H) / 2,
		BATT_NUB_W, BATT_NUB_H);

	// Fill: green when healthy, yellow when getting low, red when low.
	const color = percent <= BATT_LOW ? red : (percent <= BATT_MID ? yellow : green);
	const fillW = (percent * (BATT_W - 6) / 100) | 0;
	if (fillW > 0)
		render.fillRectangle(color, x + 3, y + 3, fillW, BATT_H - 6);

	const label = `${percent}%`;
	const labelX = x - 4 - render.getTextWidth(label, statusFont);
	render.drawText(label, statusFont, percent <= BATT_LOW ? red : fg,
		labelX, BATT_MARGIN);

	// Lightning bolt to the left of the percentage while charging.
	if (charging)
		drawBolt(labelX - BOLT_W - 3, y + (BATT_H - BOLT_H) / 2);
}

// Sneaker icon and step count, centered together at the bottom.
function drawSteps(y) {
	const label = steps === null ? "--" : withCommas(steps);
	const textW = render.getTextWidth(label, statusFont);
	const x = (render.width - SNEAKER_W - 6 - textW) / 2 | 0;
	const baseline = y + statusFont.height - descent(statusFont);
	drawPixelArt(SNEAKER, x, baseline - SNEAKER_H, { "#": fg, r: mustard });
	render.drawText(label, statusFont, fg, x + SNEAKER_W + 6, y);
}

function draw() {
	const now = new Date;

	let hours = now.getHours() % 12;
	if (hours === 0) hours = 12;
	const minutes = String(now.getMinutes()).padStart(2, "0");
	const time = `${hours}:${minutes}`;
	const day = DAYS[now.getDay()];
	const date = `${MONTHS[now.getMonth()]} ${now.getDate()}`;

	render.begin();
	render.fillRectangle(bg, 0, 0, render.width, render.height);
	drawBattery();
	drawWeather();

	// Time, then the day name and date on two lines (one line at a size
	// this big is too wide for "Wednesday, Sep 30"). The block is centered
	// vertically on its visible ink, between the status row and the steps.
	const timeH = timeFont.height - capTop(timeFont) - descent(timeFont);
	const dateLine = dateFont.height - descent(dateFont) + LINE_GAP;
	const blockHeight = timeH + GAP + dateLine * 2 - LINE_GAP - capTop(dateFont);
	const areaTop = BATT_MARGIN + statusFont.height - descent(statusFont);
	// Steps sit at the bottom, mirroring the status row's margin.
	const stepsY = render.height - BATT_MARGIN - statusFont.height + descent(statusFont);
	const areaBottom = stepsY + capTop(statusFont);
	let y = areaTop + ((areaBottom - areaTop - blockHeight) / 2 | 0) - capTop(timeFont);

	const centered = (text, font, y, color = fg) => render.drawText(text, font, color,
		(render.width - render.getTextWidth(text, font)) / 2 | 0, y);
	centered(time, timeFont, y, redOrange);
	y += timeFont.height - descent(timeFont) + GAP - capTop(dateFont);
	centered(day, dateFont, y, teal);
	centered(date, dateFont, y + dateLine);
	drawSteps(stepsY);

	render.end();
}

watch.addEventListener("minutechange", () => {
	// Every 30 minutes, and every minute until the first reading arrives
	// (the first try can fail, e.g. while the phone asks for location access).
	if (!weather || new Date().getMinutes() % 30 === 0) requestWeather();
	readSteps();
	draw();
});

