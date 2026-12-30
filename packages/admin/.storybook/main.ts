import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { fontDirs, fontFaces } from "./fonts.ts";

const withFonts = (head: string) => `${head}<style>${fontFaces()}</style>`;

// 관리자 화면의 카탈로그와 브라우저 AC 테스트: `Catalog/*`에서 화면을 둘러보고 `Tests/*`에서 인수 조건을 검증한다(개발 전용).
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
		// 본문 편집기가 하위 경로로 가져오는 꾸러미와 주소를 만드는 꾸러미, 목록의 가상 스크롤 꾸러미. 미리 묶지 않으면 첫 실행에서 새로 찾아 묶느라 스토리 테스트가 다시 시작된다.
		const include = ["history", "keymap", "model", "state", "tables", "view"].map((part) => `@tiptap/pm/${part}`);
		viteConfig.optimizeDeps = {
			...viteConfig.optimizeDeps,
			include: [
				...(viteConfig.optimizeDeps?.include ?? []),
				"react-dom",
				"es-hangul",
				"@tanstack/react-virtual",
				...include,
			],
		};
		return viteConfig;
	},
	core: { disableTelemetry: true },
};

export default config;
