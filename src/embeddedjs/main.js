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
// Tokyo travel-poster palette, nearest Pebble colors: vermilion time on a
// cream background, near-black ink for the day and date. The top and bottom
// rows sit on full-width teal stripes (a step darker than the robot
// design's teal), with cream text.
const cream = render.makeColor(255, 255, 170);	// Pastel Yellow (~#EFE3CF)
const vermilion = render.makeColor(255, 0, 0);	// Red (~#D2452F)
// One step darker than the robot design's Cadet Blue (85, 170, 170).
const stripe = render.makeColor(0, 170, 170);	// Tiffany Blue
// fg/bg are switched to cream-on-stripe while the stripes' rows draw.
let fg = black;
let bg = cream;
const red = vermilion;
const STRIPE_PAD = 9;	// stripe extends this far past the row's text
const EDGE_LINE = 4;	// thin vermilion line where the cream meets each stripe
const mustard = render.makeColor(255, 170, 0);	// Chrome Yellow (charging bolt)
// Shared by the battery percentage and the temperature so the two corners match.
const statusFont = getFont(FONT, 14);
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

// Pixel-art running shoe drawn left of the step count, toe to the right:
// '#' is the shoe (foreground), 'k' is black detail (laces, side stripe,
// outsole), '.' is left as background. Heel tab and tongue on top, laces
// stepping down to the toe, a swoosh-like side stripe, and a dark sole.
const SNEAKER = [
	".##.....##..............",
	".###...####.............",
	".####.######............",
	".#######k#####..........",
	".#########k#####........",
	".###########k######.....",
	".###kk###############...",
	".#####kkkk###kkkkk#####.",
	".#########kkkk#########.",
	"kkkkkkkkkkkkkkkkkkkkkkkk",
	".kkkkkkkkkkkkkkkkkkkkkk.",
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

// Weather: the phone fetches Open-Meteo and sends just six numbers, every 30 minutes.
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
	keys: ["REQUEST", "TEMP", "CODE", "IS_DAY", "HIGH", "LOW", "POP"],
	onReadable() {
		const msg = this.read();
		if (!msg.has("TEMP")) return;
		weather = {
			temp: msg.get("TEMP"),
			code: msg.get("CODE"),
			day: msg.get("IS_DAY") === 1,
			high: msg.get("HIGH"),
			low: msg.get("LOW"),
			pop: msg.get("POP") ?? null	// today's chance of rain or snow, %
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

// Short condition word for an Open-Meteo WMO weather code.
function conditionName(code, day) {
	if (code === 0) return day ? "SUNNY" : "CLEAR";
	if (code <= 2) return "PT CLOUDY";
	if (code === 3) return "CLOUDY";
	if (code <= 48) return "FOG";
	if (code <= 57) return "DRIZZLE";
	if (code <= 67) return "RAIN";
	if (code <= 77) return "SNOW";
	if (code <= 82) return "SHOWERS";
	if (code <= 86) return "SNOW";
	return "STORMS";
}

const isSnow = code => (code >= 71 && code <= 77) || code === 85 || code === 86;

// Condition plus today's chance of precipitation, e.g. "SUNNY · 10% RAIN",
// shortened to "PT CLOUDY · 100%" if the full line would not fit.
function conditionLine(w) {
	const name = conditionName(w.code, w.day);
	if (w.pop === null || w.pop === undefined) return name;
	const full = `${name} · ${w.pop}% ${isSnow(w.code) ? "SNOW" : "RAIN"}`;
	if (render.getTextWidth(full, statusFont) <= render.width - 2 * BATT_MARGIN) return full;
	return `${name} · ${w.pop}%`;
}

const centerText = (text, y) => render.drawText(text, statusFont, fg,
	(render.width - render.getTextWidth(text, statusFont)) / 2 | 0, y);

// Weather on the bottom stripe in two lines, mirroring the top stripe:
// icon and current temperature on the left, today's high / low on the
// right, then the condition line centered below.
function drawWeather(y, lineH) {
	if (!weather) {
		render.drawText("--°", statusFont, fg, WEATHER_MARGIN, y);
		return;
	}
	const x = WEATHER_MARGIN;
	drawWeatherIcon(weather.code, weather.day, x, y + ((statusFont.height - ICON_SIZE) / 2 | 0));
	render.drawText(`${weather.temp}°`, statusFont, fg, x + ICON_SIZE + 4, y);
	const hiLo = `${weather.high}° / ${weather.low}°`;
	render.drawText(hiLo, statusFont, fg,
		render.width - BATT_MARGIN - render.getTextWidth(hiLo, statusFont), y);
	centerText(conditionLine(weather), y + lineH);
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
function drawBattery(top) {
	const { percent, charging } = batteryState;
	const x = render.width - BATT_MARGIN - BATT_NUB_W - BATT_W;
	const y = top + ((statusFont.height - BATT_H) / 2 | 0);

	// Outline (2px) and nub.
	render.fillRectangle(fg, x, y, BATT_W, BATT_H);
	render.fillRectangle(bg, x + 2, y + 2, BATT_W - 4, BATT_H - 4);
	render.fillRectangle(fg, x + BATT_W, y + (BATT_H - BATT_NUB_H) / 2,
		BATT_NUB_W, BATT_NUB_H);

	// Fill: foreground when healthy, yellow when getting low, black when low
	// (red would clash on the stripe).
	const low = black;
	const color = percent <= BATT_LOW ? low : (percent <= BATT_MID ? yellow : fg);
	const fillW = (percent * (BATT_W - 6) / 100) | 0;
	if (fillW > 0)
		render.fillRectangle(color, x + 3, y + 3, fillW, BATT_H - 6);

	const label = `${percent}%`;
	const labelX = x - 4 - render.getTextWidth(label, statusFont);
	render.drawText(label, statusFont, percent <= BATT_LOW ? low : fg,
		labelX, top);

	// Lightning bolt to the left of the percentage while charging.
	if (charging)
		drawBolt(labelX - BOLT_W - 3, y + (BATT_H - BOLT_H) / 2);
}

// Sneaker icon and step count on the top stripe's second line, mirroring the battery.
function drawSteps(y) {
	const label = steps === null ? "--" : withCommas(steps);
	const x = WEATHER_MARGIN;
	const baseline = y + statusFont.height - descent(statusFont);
	drawPixelArt(SNEAKER, x, baseline - SNEAKER_H, { "#": fg, k: black });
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

	// Time, then the day name and date on two lines (one line at a size
	// this big is too wide for "Wednesday, Sep 30"). The block is centered
	// vertically on its visible ink, between the top and bottom stripes.
	const timeH = timeFont.height - capTop(timeFont) - descent(timeFont);
	const dateLine = dateFont.height - descent(dateFont) + LINE_GAP;
	const blockHeight = timeH + GAP + dateLine * 2 - LINE_GAP - capTop(dateFont);
	// Both stripes hold two lines of 14 px text, so they are the same height:
	// a greeting over steps and battery at the top, weather over its
	// condition at the bottom. Ink starts BATT_MARGIN from each screen edge.
	const lineH = statusFont.height - descent(statusFont) + 5;
	const greetingY = BATT_MARGIN - capTop(statusFont);
	const statusY = greetingY + lineH;
	const areaTop = statusY + statusFont.height - descent(statusFont);
	const weatherLineH = lineH;
	const weatherY = render.height - BATT_MARGIN - statusFont.height + descent(statusFont) - weatherLineH;
	const areaBottom = weatherY + capTop(statusFont);
	let y = areaTop + ((areaBottom - areaTop - blockHeight) / 2 | 0) - capTop(timeFont);

	// Stripes behind the top row and the steps, cream text on them.
	const topStripe = areaTop + STRIPE_PAD;
	const bottomStripe = areaBottom - STRIPE_PAD;
	render.fillRectangle(stripe, 0, 0, render.width, topStripe);
	render.fillRectangle(stripe, 0, bottomStripe, render.width, render.height - bottomStripe);
	render.fillRectangle(vermilion, 0, topStripe, render.width, EDGE_LINE);
	render.fillRectangle(vermilion, 0, bottomStripe - EDGE_LINE, render.width, EDGE_LINE);
	fg = cream;
	bg = stripe;
	const hour = now.getHours();
	centerText(hour < 12 ? "GOOD MORNING" : (hour < 17 ? "GOOD AFTERNOON" : "GOOD EVENING"), greetingY);
	drawBattery(statusY);
	drawSteps(statusY);
	drawWeather(weatherY, weatherLineH);
	fg = black;
	bg = cream;

	const centered = (text, font, y, color = fg) => render.drawText(text, font, color,
		(render.width - render.getTextWidth(text, font)) / 2 | 0, y);
	centered(time, timeFont, y, vermilion);
	y += timeFont.height - descent(timeFont) + GAP - capTop(dateFont);
	centered(day, dateFont, y);
	centered(date, dateFont, y + dateLine);

	render.end();
}

watch.addEventListener("minutechange", () => {
	// Every 30 minutes, and every minute until the first reading arrives
	// (the first try can fail, e.g. while the phone asks for location access).
	if (!weather || new Date().getMinutes() % 30 === 0) requestWeather();
	readSteps();
	draw();
});

