// Monti 모션 묶음(ZIP을 푼 폴더)에서 앱이 실제로 불러오는 파일만 가져온다.
// - Lottie JSON을 src/assets/lottie로 복사한다(쓱쓱 전신은 검은 손끝판 Monti-Working/monti-working-black).
// - 상태마다 멈춘 그림(still SVG)의 경로를 src/primitives/monti-stills.ts로 옮긴다. 색은 역할 이름으로 바꿔 토큰에 묶는다.
// - 전신은 상태마다 움직임 전체가 지나가는 범위를 브라우저(Playwright · lottie-web)로 재어 그 상태의 틀로 적는다.
// 쓰기: node packages/ui/scripts/import-monti-motion.mjs <풀어 둔 묶음 폴더>
// 묶음 폴더에는 Monti-Motion과 Monti-Working이 나란히 있어야 한다. 끝난 뒤 biome으로 포맷한다.
import { copyFileSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const UI = join(dirname(fileURLToPath(import.meta.url)), "..");
const pack = process.argv[2];
if (!pack) throw new Error("묶음 폴더 경로가 없습니다.");
const motion = join(pack, "Monti-Motion");
const working = join(pack, "Monti-Working");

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

/** 전신 Lottie를 1200px 정사각(그림판 1단위 = 1px)에 놓고 모든 장면을 넘기며, 보이는 조각이 지나간 범위를 잰다. */
async function measureFrames() {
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
	await browser.close();
	return frames;
}

const full = Object.fromEntries(FULL.map((state) => [state, parts(fullSource(state, "svg"))]));
const eyes = Object.fromEntries(EYES.map((state) => [state, parts(eyesSource(state, "svg"))]));
const one = (map) => {
	const boxes = new Set(Object.values(map).map((still) => still.viewBox));
	if (boxes.size !== 1) throw new Error(`그림판 크기가 상태마다 다릅니다: ${[...boxes]}`);
	return [...boxes][0];
};
const FULL_VIEWBOX_OF_PACK = one(full);
const frames = await measureFrames();
const table = (map) =>
	`{\n${Object.entries(map)
		.map(
			([state, still]) =>
				`\t${state}: [\n${still.parts.map(([role, d]) => `\t\t["${role}", "${d}"],`).join("\n")}\n\t],`,
		)
		.join("\n")}\n}`;

writeFileSync(
	join(UI, "src/primitives/monti-stills.ts"),
	`// 이 파일은 scripts/import-monti-motion.mjs가 Monti 모션 묶음의 멈춘 그림(still SVG)에서 만든다. 손으로 고치지 않는다.
// 각 조각은 [역할, 경로]다. body는 몸, tip은 손끝, line은 손끝이 그은 선(굵기 14), white는 눈 흰자, pupil은 눈동자다.

export type MontiStillPart = readonly ["body" | "tip" | "line" | "white" | "pupil", string];

/** 전신 그림판. Lottie의 1024 정사각 캔버스와 같은 자리다. */
export const FULL_VIEWBOX = "${FULL_VIEWBOX_OF_PACK}";
/** 눈 배지 그림판. Lottie의 720×497 캔버스와 같은 자리다. */
export const EYES_VIEWBOX = "${one(eyes)}";

/** 상태마다 움직임 전체가 지나가는 범위 [x, y, 너비, 높이](전신 그림판 단위). 전신은 이 틀만큼 자리를 잡는다. */
export const FULL_FRAMES = {
${Object.entries(frames)
	.map(([state, box]) => `\t${state}: [${box.join(", ")}],`)
	.join("\n")}
} satisfies Record<string, readonly [number, number, number, number]>;

export const FULL_STILLS = ${table(full)} satisfies Record<string, readonly MontiStillPart[]>;

export const EYES_STILLS = ${table(eyes)} satisfies Record<string, readonly MontiStillPart[]>;
`,
);
console.log(`전신 ${FULL.length} · 눈 배지 ${EYES.length}을 가져왔습니다.`);
