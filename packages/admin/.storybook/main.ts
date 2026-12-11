import type { StorybookConfig } from "@storybook/react-vite";
import { fontDirs, fontFaces } from "./fonts.ts";

const withFonts = (head: string) => `${head}<style>${fontFaces()}</style>`;

// 관리자 화면의 카탈로그: 화면을 fixture 시나리오(default · extreme · empty)마다, 밝은 테마와 어두운 테마로 본다(개발 전용).
const config: StorybookConfig = {
	framework: "@storybook/react-vite",
	stories: ["../src/**/*.stories.tsx"],
	addons: ["@storybook/addon-themes"],
	staticDirs: [
		{ from: fontDirs.pretendard, to: "/fonts/pretendard" },
		{ from: fontDirs.plex, to: "/fonts/ibm-plex-mono" },
		"../public",
	],
	previewHead: withFonts,
	core: { disableTelemetry: true },
};

export default config;
