import type { Meta } from "@storybook/react-vite";
import { useEffect, useRef } from "react";
import { configure } from "storybook/test";
import type { AdminPlugin } from "../entities/plugin/plugin.ts";
import type { Scenario } from "../fixtures/scenarios.ts";
import type { Language } from "../shared/i18n/i18n.tsx";
import { writePref } from "../shared/settings/prefs.ts";
import { MontiAdminDemo } from "./monti-admin-demo.tsx";

// `findBy*`와 `waitFor`가 기다리는 최대 시간. 기본값 1초는 느린 CI에서 팝오버가 다 닫히기 전에 끝난다(편집 화면은 `story-harness.tsx`).
configure({ asyncUtilTimeout: 5000 });

export interface AdminAtProps {
	hash: string;
	scenario?: Scenario;
	delay?: number;
	signedOut?: boolean;
	theme?: "light" | "dark";
	language?: Language;
	plugins?: readonly AdminPlugin[];
}

/** Storybook 도구 막대의 테마 · 언어를 관리자 개인 설정으로 넘길 때 쓰는 값. */
function globalsToAdminProps(globals: Record<string, unknown>): Pick<AdminAtProps, "theme" | "language"> {
	return {
		theme: globals.theme === "dark" ? "dark" : globals.theme === "light" ? "light" : undefined,
		language: globals.language === "en" ? "en" : globals.language === "ko" ? "ko" : undefined,
	};
}

/** 스토리 종료 시 `?scenario=` · `?delay=` 쿼리를 원래대로 돌려놓는 `beforeEach` 도우미. */
export function resetStorySearch() {
	const { search } = window.location;
	return () => window.history.replaceState(null, "", search || window.location.pathname);
}

/** 카탈로그 스토리 공통 메타 조각(`title`만 각 파일이 정적으로 둔다). */
export const catalogDefaults = {
	component: AdminAt,
	parameters: { layout: "fullscreen" },
	beforeEach: resetStorySearch,
	render: (args, { globals }) => <AdminAt {...args} {...globalsToAdminProps(globals)} />,
} satisfies Omit<Meta<typeof AdminAt>, "title">;

/** 지정한 해시와 시나리오로 전체 데모 앱(`<MontiAdminDemo />`)을 띄우는 스토리 호스트. */
export function AdminAt({ hash, scenario, delay, signedOut, theme, language, plugins }: AdminAtProps) {
	const mountKey = `${scenario ?? "default"}:${delay ?? 0}:${signedOut ? "out" : "in"}:${hash}`;
	const initialized = useRef<string | null>(null);

	if (initialized.current !== mountKey) {
		initialized.current = mountKey;
		localStorage.clear();
		if (theme) writePref("screenMode", theme);
		if (language) writePref("language", language);
		const search = new URLSearchParams(window.location.search);
		if (scenario) search.set("scenario", scenario);
		else search.delete("scenario");
		if (delay) search.set("delay", String(delay));
		else search.delete("delay");
		if (signedOut) search.set("signedOut", "1");
		else search.delete("signedOut");
		const nextQuery = search.toString();
		window.history.replaceState(null, "", nextQuery ? `?${nextQuery}` : window.location.pathname);
		window.location.hash = hash;
	}

	useEffect(() => {
		if (theme) writePref("screenMode", theme);
	}, [theme]);

	useEffect(() => {
		if (language) writePref("language", language);
	}, [language]);

	return <MontiAdminDemo key={mountKey} plugins={plugins} />;
}
