import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import "./preview.css";

const preview: Preview = {
	// 부품마다 문서 쪽(기본 이야기 · 속성 표 · 이야기 모음)을 저절로 만든다.
	tags: ["autodocs"],
	parameters: {
		layout: "padded",
		a11y: { test: "todo" },
		options: {
			storySort: {
				method: "alphabetical",
				order: ["Overview", ["ComponentSheet", "PatternSheet", "Screens"], "Components", "Primitives", "Patterns", "*"],
			},
		},
	},
	decorators: [
		withThemeByDataAttribute({
			themes: { light: "light", dark: "dark" },
			defaultTheme: "light",
			attributeName: "data-theme",
			parentSelector: "html",
		}),
	],
};

export default preview;
