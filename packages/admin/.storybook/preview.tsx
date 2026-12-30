import { TooltipProvider } from "@monti-cms/ui";
import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { lazy, Suspense } from "react";
import { I18nProvider, type Language } from "../src/shared/i18n/i18n.tsx";
import "../src/styles.css";
import { assertLayoutClean, type LayoutLintOptions } from "./layout-lint.ts";

const isTestRun = import.meta.env.MODE === "test";
// 개발용 Storybook 캔버스에서만 브라우저 핀 피드백 툴바(Agentation)를 띄운다(테스트·빌드 제외).
const DevFeedback =
	import.meta.env.DEV && !isTestRun
		? lazy(() => import("agentation").then((mod) => ({ default: mod.Agentation })))
		: null;
// 시험 중 웹 글꼴이 실렸는지 본다. 주소(fonts.ts)나 staticDirs가 바뀌면 글꼴이 조용히 시스템 글꼴로 바뀌어
// macOS와 Linux(CI)의 글자 폭이 달라진다. `load()`가 빈 배열이 아니라는 것만으로는 실렸다는 증거가 되지 않는다.
const HANGUL_FONT = "Monti Pretendard Hangul";
async function assertFontLoaded() {
	// 글꼴 파일을 받지 못하면 load()가 NetworkError로 거절한다. 그때도 아래의 상태 검사로 같은 말을 낸다.
	await document.fonts.load(`16px "${HANGUL_FONT}"`, "가").catch(() => []);
	const faces = [...document.fonts].filter((face) => face.family.replace(/^"|"$/g, "") === HANGUL_FONT);
	if (faces.length === 0 || faces.some((face) => face.status !== "loaded")) {
		throw new Error(`글꼴을 불러오지 못했다: ${HANGUL_FONT}. fonts.ts의 주소와 main.ts의 staticDirs를 본다.`);
	}
}

let capturedErrors: string[] = [];
let restoreConsoleError: (() => void) | null = null;

// 화면 스토리의 바탕: 말(도구 막대의 language)과 툴팁. 테마는 html의 data-theme다.
// 컴포넌트 문서(autodocs)는 `@monti-cms/ui`(:6007)가 맡는다. admin(:6008)은 전체 화면 카탈로그와 브라우저 AC 테스트를 나눈다.
const preview: Preview = {
	parameters: {
		layout: "fullscreen",
		controls: { expanded: true },
		a11y: { test: "todo" },
		options: {
			storySort: {
				order: [
					"Catalog",
					["Translation", "Editor", "List", "Media"],
					"Tests",
					[
						"App",
						"List",
						"Media",
						"Editor",
						[
							"Page",
							"Translation",
							"Translation Edge",
							"Session",
							"Media Field",
							"Blocks",
							"Structure",
							"Handle",
							"Slash",
							"Link & Code",
							"Media",
							"Table",
							"Footnote",
							"Upload",
						],
						"Shared",
					],
					"*",
				],
			},
		},
	},
	async beforeAll() {
		if (isTestRun) await assertFontLoaded();
	},
	beforeEach() {
		if (!isTestRun) return;
		capturedErrors = [];
		const original = console.error;
		console.error = (...args: unknown[]) => {
			capturedErrors.push(args.map(String).join(" "));
			original(...args);
		};
		restoreConsoleError = () => {
			console.error = original;
			restoreConsoleError = null;
		};
	},
	afterEach({ canvasElement, parameters }) {
		if (!isTestRun) return;
		const options = (parameters.layoutLint ?? {}) as LayoutLintOptions;
		const allowed = options.allowConsoleError ?? [];
		const unexpected = capturedErrors.filter(
			(message) =>
				!allowed.some((pattern) =>
					typeof pattern === "string"
						? message.includes(pattern)
						: new RegExp(pattern.source, pattern.flags).test(message),
				),
		);
		restoreConsoleError?.();
		if (unexpected.length > 0) {
			throw new Error(
				`스토리 실행 중 예상치 못한 console.error ${unexpected.length}건 발생:\n${unexpected.join("\n")}`,
			);
		}
		assertLayoutClean(canvasElement, options);
	},
	globalTypes: {
		language: {
			description: "관리자 언어",
			toolbar: { icon: "globe", items: ["ko", "en"], dynamicTitle: true },
		},
	},
	initialGlobals: { language: "ko" },
	decorators: [
		(Story, context) => (
			<I18nProvider language={(context.globals.language as Language) ?? "ko"}>
				<TooltipProvider>
					<Story />
				</TooltipProvider>
				{DevFeedback !== null && context.viewMode === "story" ? (
					<Suspense fallback={null}>
						<DevFeedback
							endpoint="http://localhost:4747"
							appName={`Monti Admin Storybook · ${context.title} / ${context.name}`}
						/>
					</Suspense>
				) : null}
			</I18nProvider>
		),
		withThemeByDataAttribute({
			themes: { light: "light", dark: "dark" },
			defaultTheme: "light",
			attributeName: "data-theme",
			parentSelector: "html",
		}),
	],
};

export default preview;
