import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import { TooltipProvider } from "../src/primitives/tooltip.tsx";
import "./preview.css";

const preview: Preview = {
	parameters: {
		layout: "fullscreen",
		controls: { expanded: true },
		options: {
			storySort: { order: ["Overview", "Buttons", "Inputs", "Choices", "Menus", "Overlays", "Status"] },
		},
	},
	decorators: [
		(Story) => (
			<TooltipProvider>
				<div className="monti-admin sb-frame">
					<Story />
				</div>
			</TooltipProvider>
		),
		// 토큰의 어두운 선택자는 html의 `data-theme="dark"`다. 도구 막대가 바꾼다.
		withThemeByDataAttribute({
			themes: { light: "light", dark: "dark" },
			defaultTheme: "light",
			attributeName: "data-theme",
			parentSelector: "html",
		}),
	],
};

export default preview;
