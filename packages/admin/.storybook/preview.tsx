import { TooltipProvider } from "@monti-cms/ui";
import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { I18nProvider, type Language } from "../src/shared/i18n/i18n.tsx";
import "../src/styles.css";

// 화면 스토리의 바탕: 말(도구 막대의 language)과 툴팁. 테마는 html의 data-theme다.
const preview: Preview = {
	// 화면마다 문서 쪽(기본 이야기 · 속성 표 · 이야기 모음)을 저절로 만든다.
	tags: ["autodocs"],
	parameters: {
		layout: "fullscreen",
		controls: { expanded: true },
		a11y: { test: "todo" },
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
