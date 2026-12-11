import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";
import "../src/styles.css";

// 화면 스토리는 관리자 뿌리(.monti-admin)를 스스로 그린다(`AdminStory`). 여기서는 테마만 바꾼다.
const preview: Preview = {
	parameters: {
		layout: "fullscreen",
		controls: { expanded: true },
	},
	decorators: [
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
