import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { fontDirs, fontFaces } from "./fonts.ts";

const withFonts = (head: string) => `${head}<style>${fontFaces()}</style>`;

// 디자인 시스템의 카탈로그: 부품마다 문서(--docs) 한 장과 종류·크기·상태 이야기를 밝은 테마와 어두운 테마로 본다(개발 전용, 배포하지 않는다).
// 이야기 제목은 파일 경로에서 온다. 두 폴더를 각자의 뿌리로 잡아 `button`, `split-button`처럼 부품 이름만 남긴다.
const config: StorybookConfig = {
	framework: "@storybook/react-vite",
	stories: [
		{ directory: "../src/components/ui", files: "*.stories.tsx" },
		{ directory: "../src/primitives", files: "*.stories.tsx" },
	],
	addons: ["@storybook/addon-docs", "@storybook/addon-themes"],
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
