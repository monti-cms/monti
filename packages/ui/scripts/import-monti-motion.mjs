// Monti 모션 묶음(ZIP을 푼 폴더)에서 앱이 실제로 불러오는 파일만 가져온다.
// - Lottie JSON을 src/assets/lottie로 복사한다(쓱쓱 전신은 검은 손끝판 Monti-Working/monti-working-black).
// - 상태마다 멈춘 그림(still SVG)의 경로를 src/assets/monti-stills.json으로 옮긴다. 색은 역할 이름으로 바꿔 토큰에 묶는다.
// - 전신은 상태마다 움직임 전체가 지나가는 범위를 브라우저(Playwright · lottie-web)로 재어 그 상태의 틀로 적는다.
// - 쓱쓱의 멈춘 그림은 묶음의 것이 눈을 깜빡이는 장면이라, 움직임의 131번째 장면(눈을 뜨고 고리를 다 그은 때)에서 옮긴다.
// - AI 제안 표시(한 고리)의 경로는 src/assets/monti-loop.json으로 옮긴다.
// 쓰기: node packages/ui/scripts/import-monti-motion.mjs <풀어 둔 묶음 폴더>
// 묶음 폴더에는 Monti-Motion · Monti-Working · Monti-Ink가 나란히 있어야 한다. 끝난 뒤 biome으로 포맷한다.
import { copyFileSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const UI = join(dirname(fileURLToPath(import.meta.url)), "..");
const pack = process.argv[2];
if (!pack) throw new Error("묶음 폴더 경로가 없습니다.");
const motion = join(pack, "Monti-Motion");
const working = join(pack, "Monti-Working");
const ink = join(pack, "Monti-Ink");

const FULL = ["idle", "working", "result", "done", "problem", "empty", "search", "dizzy", "puddle"];
const EYES = ["idle", "working", "result", "done", "problem"];

const fullSource = (state, ext) =>
	state === "working"
		? join(working, `monti-working-black.${ext}`)
		: join(motion, ext === "json" ? "lottie" : "still", `monti-${state}.${ext}`);
const eyesSource = (state, ext) => join(motion, ext === "json" ? "lottie" : "still", `monti-eyes-${state}.${ext}`);

const assets = join(UI, "src/assets/lottie");
for (const file of readdirSync(assets)) if (file.endsWith(".json")) rmSync(join(assets, file));
for (const state of FULL) copyFileSync(fullSource(state, "json"), join(assets, `monti-${state}.json`));
for (const state of EYES) copyFileSync(eyesSource(state, "json"), join(assets, `monti-eyes-${state}.json`));

// 묶음의 색 → 역할. 몸은 --monti-brand, 손끝과 손끝이 그은 선은 --monti-brand-tip을 따른다.
const ROLE = { "#F53836": "body", "#22232B": "tip", "#FFFEFA": "white", "#212223": "pupil" };

const round = (d) => d.replace(/-?\d*\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10));

function parts(file) {
	const svg = readFileSync(file, "utf8");
	const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
	const out = [];
	for (const [tag] of svg.matchAll(/<path [^>]+>/g)) {
		const attr = (name) => tag.match(new RegExp(` ${name}="([^"]+)"`))?.[1];
		if (attr("opacity") === "0") continue;
		const stroke = attr("stroke");
		const role = stroke ? "line" : ROLE[attr("fill").toUpperCase()];
		if (!role || (stroke && ROLE[stroke.toUpperCase()] !== "tip"))
			throw new Error(`모르는 색: ${file} ${tag.slice(0, 80)}`);
		if (stroke && attr("stroke-width") !== "14") throw new Error(`선 굵기가 바뀌었습니다: ${file}`);
		out.push([role, round(attr("d"))]);
	}
	return { viewBox, parts: out };
}

/** 선 굵기의 절반과 가장자리 흐림을 덮는 여유(그림판 단위). */
const PAD = 8;

/** 쓱쓱의 멈춘 그림으로 쓸 장면. 소유자가 골랐다. */
const WORKING_STILL_FRAME = 131;

/** lottie-web이 그린 색(`rgb(245,55,54)`처럼 1 낮게 나오기도 한다) → 역할. */
function roleOfRgb(color) {
	const rgb = color.match(/\d+/g).map(Number);
	for (const [hex, role] of Object.entries(ROLE)) {
		const want = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
		if (want.every((n, i) => Math.abs(n - rgb[i]) <= 1)) return role;
	}
	throw new Error(`모르는 색: ${color}`);
}

/** Lottie의 한 장면을 멈춘 그림 조각으로 옮긴다. 경로의 점을 그림판 좌표로 바꾸고, 보이지 않는 조각은 뺀다. */
async function partsOfFrame(page, data, frame) {
	const drawn = await page.evaluate(
		async ({ animationData, frame }) => {
			const host = document.getElementById("c");
			host.replaceChildren();
			const anim = window.lottie.loadAnimation({
				container: host,
				renderer: "svg",
				loop: false,
				autoplay: false,
				animationData,
			});
			await new Promise((done) => anim.addEventListener("DOMLoaded", done));
			anim.goToAndStop(frame, true);
			const out = [];
			for (const path of host.querySelectorAll("path")) {
				const d = path.getAttribute("d");
				if (!d || !path.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
				const { a, b, c, d: e, e: tx, f: ty } = path.getScreenCTM();
				// lottie-web은 절대 좌표 명령(M · C · L · z)만 쓴다. 다른 명령이면 점을 잘못 읽으므로 멈춘다.
				if (/[^MCLzZ\d\s,.eE+-]/.test(d)) throw new Error(`모르는 경로 명령: ${d.slice(0, 80)}`);
				const moved = d.replace(/(-?[\d.]+(?:e-?\d+)?)[\s,]+(-?[\d.]+(?:e-?\d+)?)/g, (_, x, y) => {
					return `${a * x + c * y + tx} ${b * x + e * y + ty}`;
				});
				const look = getComputedStyle(path);
				const line = look.stroke !== "none";
				out.push({
					d: moved,
					line,
					color: line ? look.stroke : look.fill,
					width: Number.parseFloat(look.strokeWidth) * Math.hypot(a, b),
				});
			}
			anim.destroy();
			return out;
		},
		{ animationData: data, frame },
	);
	return drawn.map(({ d, line, color, width }) => {
		const role = roleOfRgb(color);
		if (line && (role !== "tip" || Math.round(width) !== 14)) throw new Error(`선이 바뀌었습니다: ${color} ${width}`);
		return [line ? "line" : role, d];
	});
}

/** 전신 Lottie를 1200px 정사각(그림판 1단위 = 1px)에 놓고 모든 장면을 넘기며, 보이는 조각이 지나간 범위를 잰다. */
async function readMotion() {
	const require = createRequire(join(UI, "package.json"));
	const { chromium } = require("playwright");
	const browser = await chromium.launch();
	const page = await browser.newPage({ viewport: { width: 1400, height: 1400 } });
	await page.setContent('<div id="c" style="position:absolute;left:0;top:0;width:1200px;height:1200px"></div>');
	await page.addScriptTag({ path: require.resolve("lottie-web/build/player/lottie_light.js") });
	const [vx, vy] = FULL_VIEWBOX_OF_PACK.split(" ").map(Number);
	const frames = {};
	for (const state of FULL) {
		const data = JSON.parse(readFileSync(fullSource(state, "json"), "utf8"));
		const box = await page.evaluate(async (animationData) => {
			const host = document.getElementById("c");
			host.replaceChildren();
			const anim = window.lottie.loadAnimation({
				container: host,
				renderer: "svg",
				loop: false,
				autoplay: false,
				animationData,
			});
			await new Promise((done) => anim.addEventListener("DOMLoaded", done));
			const edge = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
			for (let f = 0; f <= anim.totalFrames; f += 1) {
				anim.goToAndStop(f, true);
				for (const path of host.querySelectorAll("path")) {
					if (!path.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
					const r = path.getBoundingClientRect();
					if (r.width === 0 && r.height === 0) continue;
					edge.left = Math.min(edge.left, r.left);
					edge.top = Math.min(edge.top, r.top);
					edge.right = Math.max(edge.right, r.right);
					edge.bottom = Math.max(edge.bottom, r.bottom);
				}
			}
			anim.destroy();
			return edge;
		}, data);
		const x = Math.floor(vx + box.left - PAD);
		const y = Math.floor(vy + box.top - PAD);
		frames[state] = [x, y, Math.ceil(vx + box.right + PAD) - x, Math.ceil(vy + box.bottom + PAD) - y];
	}
	const still = await partsOfFrame(
		page,
		JSON.parse(readFileSync(fullSource("working", "json"), "utf8")),
		WORKING_STILL_FRAME,
	);
	await browser.close();
	// 화면(0,0)이 그림판의 (vx, vy)이므로 그만큼 옮긴다.
	const shift = (d) =>
		d
			.replace(/(-?[\d.]+(?:e-?\d+)?) (-?[\d.]+(?:e-?\d+)?)/g, (_, x, y) => `${Number(x) + vx} ${Number(y) + vy}`)
			.replace(/\s*([MCLzZ])\s*/g, "$1");
	return { frames, workingStill: still.map(([role, d]) => [role, round(shift(d))]) };
}

const full = Object.fromEntries(FULL.map((state) => [state, parts(fullSource(state, "svg"))]));
const eyes = Object.fromEntries(EYES.map((state) => [state, parts(eyesSource(state, "svg"))]));
const one = (map) => {
	const boxes = new Set(Object.values(map).map((still) => still.viewBox));
	if (boxes.size !== 1) throw new Error(`그림판 크기가 상태마다 다릅니다: ${[...boxes]}`);
	return [...boxes][0];
};
const FULL_VIEWBOX_OF_PACK = one(full);
const { frames, workingStill } = await readMotion();
full.working.parts = workingStill;

/** AI가 제안한 값의 이름 옆에 서는 한 고리. 색은 쓰는 쪽이 정한다. */
const loopSvg = readFileSync(join(ink, "svg/monti-ink-loop-current.svg"), "utf8");
const loop = { viewBox: loopSvg.match(/viewBox="([^"]+)"/)[1], d: loopSvg.match(/ d="([^"]+)"/)[1] };
const partsOf = (map) => Object.fromEntries(Object.entries(map).map(([state, still]) => [state, still.parts]));

// 데이터는 그림 파일 곁(src/assets)의 JSON으로 둔다. 타입은 src/primitives/monti-stills.ts가 붙인다.
writeFileSync(
	join(UI, "src/assets/monti-stills.json"),
	`${JSON.stringify({ fullViewBox: FULL_VIEWBOX_OF_PACK, eyesViewBox: one(eyes), frames, full: partsOf(full), eyes: partsOf(eyes) }, null, "\t")}\n`,
);
writeFileSync(join(UI, "src/assets/monti-loop.json"), `${JSON.stringify(loop, null, "\t")}\n`);
console.log(`전신 ${FULL.length} · 눈 배지 ${EYES.length}을 가져왔습니다.`);
