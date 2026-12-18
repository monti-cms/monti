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
let capturedErrors: string[] = [];
let restoreConsoleError: (() => void) | null = null;

// 화면 스토리의 바탕: 말(도구 막대의 language)과 툴팁. 테마는 html의 data-theme다.
const preview: Preview = {
	// 화면마다 문서 쪽(기본 이야기 · 속성 표 · 이야기 모음)을 저절로 만든다.
	tags: ["autodocs"],
	parameters: {
		layout: "fullscreen",
		controls: { expanded: true },
		a11y: { test: "todo" },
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
		const errors = [...capturedErrors];
		restoreConsoleError?.();
		if (!options.allowConsoleError && errors.length > 0) {
			throw new Error(`스토리 실행 중 console.error ${errors.length}건 발생:\n${errors.join("\n")}`);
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
