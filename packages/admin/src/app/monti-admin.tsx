import { Box, Toaster, TooltipProvider } from "@monti-cms/shared-ui";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { scenarioOf } from "../fixtures/scenarios.ts";
import { I18nProvider } from "../i18n/i18n.tsx";
import { usePref } from "../settings/prefs.ts";
import { FixturesProvider } from "./demo.tsx";
import { createAdminRouter } from "./routes.tsx";

/** 화면 모드를 html의 `data-theme`에 건다(시스템이면 시스템의 모드를 따른다). */
function useScreenMode(mode: "system" | "light" | "dark") {
	useEffect(() => {
		const query = matchMedia("(prefers-color-scheme: dark)");
		const apply = () =>
			document.documentElement.setAttribute(
				"data-theme",
				mode === "system" ? (query.matches ? "dark" : "light") : mode,
			);
		apply();
		query.addEventListener("change", apply);
		return () => query.removeEventListener("change", apply);
	}, [mode]);
}

/**
 * 관리자 앱 한 벌(데모): 해시 라우터, 틀, 말, 개인 설정. 데이터는 주소의 `?scenario=default|extreme|empty`로 고른 fixture다.
 * 사이트(예: `@monti-cms/next`)는 이것 하나를 페이지에 놓는다.
 */
export function MontiAdmin() {
	const [router] = useState(createAdminRouter);
	const [language] = usePref("language");
	const [screenMode] = usePref("screenMode");
	useScreenMode(screenMode);
	return (
		<div className="monti-admin">
			<I18nProvider language={language}>
				<TooltipProvider>
					<FixturesProvider scenario={scenarioOf(window.location.search)}>
						<Box height="screen">
							<RouterProvider router={router} />
						</Box>
					</FixturesProvider>
					<Toaster />
				</TooltipProvider>
			</I18nProvider>
		</div>
	);
}
