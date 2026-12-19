import Poco from "commodetto/Poco";
import Battery from "embedded:sensor/Battery";
import Message from "pebble/message";
import parseBMF from "commodetto/parseBMF";
import parseRLE from "commodetto/parseRLE";

let render = new Poco(screen);

// Custom font, built from assets/NotoSans-Bold.ttf by manifest.json.
function getFont(name, size) {
	const font = parseBMF(new Resource(`${name}-${size}.fnt`));
	font.bitmap = parseRLE(new Resource(`${name}-${size}-alpha.bm4`));
	return font;
}

const timeFont = getFont("NotoSans-Bold", 72);
const dateFont = new render.Font("Gothic-Bold", 28);
const black = render.makeColor(0, 0, 0);
const white = render.makeColor(255, 255, 255);
// Inverted = white on black.
const INVERTED = true;
const fg = INVERTED ? white : black;
const bg = INVERTED ? black : white;
const red = render.makeColor(255, 0, 0);
const green = render.makeColor(0, 170, 0);
// Shared by the battery percentage and the temperature so the two corners match.
const statusFont = new render.Font("Gothic-Bold", 24);
const sunColor = render.makeColor(255, 170, 0);
const yellow = render.makeColor(255, 255, 0);
const cloudColor = render.makeColor(170, 170, 170);
const rainColor = render.makeColor(0, 85, 255);
const snowColor = render.makeColor(85, 170, 255);

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
	"Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GAP = 4;
// The 72 px font's line box has empty space under the digits; skip it in the layout.
const TIME_TRIM = 18;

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

function draw() {
	const now = new Date;

	let hours = now.getHours() % 12;
	if (hours === 0) hours = 12;
	const minutes = String(now.getMinutes()).padStart(2, "0");
	const time = `${hours}:${minutes}`;
	const date = `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;

	render.begin();
	render.fillRectangle(bg, 0, 0, render.width, render.height);
	drawBattery();
	drawWeather();

	// Center the time + date block vertically as a unit.
	const blockHeight = timeFont.height - TIME_TRIM + GAP + dateFont.height;
	const top = (render.height - blockHeight) / 2;

	render.drawText(time, timeFont, fg,
		(render.width - render.getTextWidth(time, timeFont)) / 2, top);
	render.drawText(date, dateFont, fg,
		(render.width - render.getTextWidth(date, dateFont)) / 2,
		top + timeFont.height - TIME_TRIM + GAP);

	render.end();
}

watch.addEventListener("minutechange", () => {
	// Every 30 minutes, and every minute until the first reading arrives
	// (the first try can fail, e.g. while the phone asks for location access).
	if (!weather || new Date().getMinutes() % 30 === 0) requestWeather();
	draw();
});

