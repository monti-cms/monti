import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { lazy, Suspense } from "react";
import "./preview.css";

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

const preview: Preview = {
	// 부품마다 문서 쪽(기본 이야기 · 속성 표 · 이야기 모음)을 저절로 만든다.
	tags: ["autodocs"],
	async beforeAll() {
		if (isTestRun) await assertFontLoaded();
	},
	parameters: {
		layout: "padded",
		a11y: { test: "todo" },
		options: {
			storySort: {
				method: "alphabetical",
				order: [
					"Overview",
					["Foundations", "Components", "Editor", "AI", "Screens"],
					"Foundations",
					["Brand", "MontiMotion", "Icon"],
					"Components",
					["Actions", "Forms", "Display", "Overlays", "Feedback", "Layout"],
					"Editor",
					["BlockHandle", "SlashCommand", "FormattingBar", "MediaBlocks", "TableTools", "FootnoteList", "EditorTopbar"],
					"AI",
					[
						"AiMark",
						"Proposal",
						"ProposalCard",
						"Suggestion",
						"ToolApprovalCard",
						"AIChatPanel",
						"ChatInput",
						"ChatThread",
						"ModelMenu",
						"MontiLauncher",
						"Trace",
					],
					"*",
				],
			},
		},
	},
	decorators: [
		(Story, context) => (
			<>
				<Story />
				{DevFeedback !== null && context.viewMode === "story" ? (
					<Suspense fallback={null}>
						<DevFeedback
							endpoint="http://localhost:4747"
							appName={`Monti UI Storybook · ${context.title} / ${context.name}`}
						/>
					</Suspense>
				) : null}
			</>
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
