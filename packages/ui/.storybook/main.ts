import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { fontDirs, fontFaces } from "./fonts.ts";

const withFonts = (head: string) => `${head}<style>${fontFaces()}</style>`;

// 디자인 시스템 카탈로그: 원자 부품(components/ui), Monti 기초 부품(primitives), 조합 부품(patterns)의 문서와 이야기를 밝게·어둡게 본다.
const config: StorybookConfig = {
	framework: "@storybook/react-vite",
	stories: [
		{ directory: "../src/components/ui", files: "*.stories.tsx" },
		{ directory: "../src/primitives", files: "*.stories.tsx" },
		{ directory: "../src/patterns", files: "*.stories.tsx" },
	],
	addons: ["@storybook/addon-docs", "@storybook/addon-themes", "@storybook/addon-a11y", "@storybook/addon-vitest"],
	staticDirs: [
		{ from: fontDirs.pretendard, to: "/fonts/pretendard" },
		{ from: fontDirs.plex, to: "/fonts/ibm-plex-mono" },
	],
	previewHead: withFonts,
	viteFinal(viteConfig) {
		viteConfig.plugins = [...(viteConfig.plugins ?? []), tailwindcss()];
		return viteConfig;
	},
	core: { disableTelemetry: true },
};

export default config;
