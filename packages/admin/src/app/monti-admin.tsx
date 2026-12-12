import { TooltipProvider } from "@monti-cms/ui";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { conversationOf } from "../fixtures/conversation.ts";
import { scenarioOf } from "../fixtures/scenarios.ts";
import { I18nProvider } from "../i18n/i18n.tsx";
import { usePref } from "../settings/prefs.ts";
import { AiDockProvider } from "./ai-context.tsx";
import { FixturesProvider } from "./demo.tsx";
import { createAdminRouter } from "./routes.tsx";

/** 화면 모드를 html의 `data-theme`에 건다(시스템이면 시스템의 모드를 따른다). */
function useScreenMode(mode: "system" | "light" | "dark") {
	useEffect(() => {
		const query = matchMedia("(prefers-color-scheme: dark)");
		const apply = () => {
			const theme = mode === "system" ? (query.matches ? "dark" : "light") : mode;
			document.documentElement.setAttribute("data-theme", theme);
			document.documentElement.style.colorScheme = theme;
		};
		apply();
		query.addEventListener("change", apply);
		return () => query.removeEventListener("change", apply);
	}, [mode]);
}

/**
 * 관리자 앱 한 벌(데모): 해시 라우터, 말, 개인 설정, 그리고 라우터 바깥의 Monti AI 상태(화면을 오가도 대화가 남는다).
 * 데이터는 주소의 `?scenario=default|extreme|empty`로 고른 fixture다. 사이트(예: `@monti-cms/next`)는 이것 하나를 페이지에 놓는다.
 */
export function MontiAdmin() {
	const [router] = useState(createAdminRouter);
	const [scenario] = useState(() => scenarioOf(window.location.search));
	const [language] = usePref("language");
	const [screenMode] = usePref("screenMode");
	useScreenMode(screenMode);
	return (
		<I18nProvider language={language}>
			<TooltipProvider>
				<FixturesProvider scenario={scenario}>
					<AiDockProvider script={conversationOf(scenario)}>
						<RouterProvider router={router} />
					</AiDockProvider>
				</FixturesProvider>
			</TooltipProvider>
		</I18nProvider>
	);
}
