import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import "./preview.css";

const preview: Preview = {
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="monti-root sb-frame">
				<Story />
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
