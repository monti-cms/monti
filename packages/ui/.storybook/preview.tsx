import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { lazy, Suspense } from "react";
import "./preview.css";

// 개발용 Storybook 캔버스에서만 브라우저 핀 피드백 툴바(Agentation)를 띄운다(테스트·빌드 제외).
const DevFeedback =
	import.meta.env.DEV && import.meta.env.MODE !== "test"
		? lazy(() => import("agentation").then((mod) => ({ default: mod.Agentation })))
		: null;

const preview: Preview = {
	// 부품마다 문서 쪽(기본 이야기 · 속성 표 · 이야기 모음)을 저절로 만든다.
	tags: ["autodocs"],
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
