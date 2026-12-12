import { TooltipProvider } from "@monti-cms/shared-ui";
import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { I18nProvider, type Language } from "../src/i18n/i18n.tsx";
import "../src/styles.css";

// 화면 스토리의 바탕: 관리자 뿌리(.monti-admin), 말(도구 막대의 language), 툴팁. 테마는 html의 data-theme다.
const preview: Preview = {
	parameters: {
		layout: "fullscreen",
		controls: { expanded: true },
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
			<div className="monti-root monti-admin">
				<I18nProvider language={(context.globals.language as Language) ?? "ko"}>
					<TooltipProvider>
						<Story />
					</TooltipProvider>
				</I18nProvider>
			</div>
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
