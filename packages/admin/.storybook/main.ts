import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { fontDirs, fontFaces } from "./fonts.ts";

const withFonts = (head: string) => `${head}<style>${fontFaces()}</style>`;

// 관리자 화면의 카탈로그: 화면을 fixture 시나리오(default · extreme · empty)마다, 밝은 테마와 어두운 테마로 본다(개발 전용).
// 화면마다 문서(--docs) 한 장이 저절로 선다.
const config: StorybookConfig = {
	framework: "@storybook/react-vite",
	stories: ["../src/**/*.stories.tsx"],
	addons: ["@storybook/addon-docs", "@storybook/addon-themes", "@storybook/addon-a11y", "@storybook/addon-vitest"],
	staticDirs: [
		{ from: fontDirs.pretendard, to: "/fonts/pretendard" },
		{ from: fontDirs.plex, to: "/fonts/ibm-plex-mono" },
		"../public",
	],
	previewHead: withFonts,
	viteFinal(viteConfig) {
		viteConfig.plugins = [...(viteConfig.plugins ?? []), tailwindcss()];
		// 본문 편집기가 하위 경로로 가져오는 꾸러미와 주소를 만드는 꾸러미. 미리 묶지 않으면 첫 실행에서 새로 찾아 묶느라 스토리 테스트가 다시 시작된다.
		const include = ["history", "model", "state", "tables", "view"].map((part) => `@tiptap/pm/${part}`);
		viteConfig.optimizeDeps = {
			...viteConfig.optimizeDeps,
			include: [...(viteConfig.optimizeDeps?.include ?? []), "react-dom", "es-hangul", ...include],
		};
		return viteConfig;
	},
	core: { disableTelemetry: true },
};

export default config;
