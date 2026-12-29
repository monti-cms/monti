import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { demoApiOf } from "./app/demo-api.ts";
import { MontiAdminDemo } from "./app/monti-admin-demo.tsx";
import { defineAdminPlugin } from "./entities/plugin/plugin.ts";
import { deployPlugin, mdxPlugin, seoPlugin } from "./fixtures/plugins.tsx";
import { loadFonts } from "./fonts.ts";
import "./styles.css";

// 데모 진입점(`pnpm --filter @monti-cms/admin dev`). 데이터는 주소의 `?scenario=default|extreme|empty`로,
// 응답 지연은 `?delay=<ms>`, 데모 플러그인은 `?plugins=demo`로 고른다. `?api=<경로>`가 있으면 픽스처 대신 같은 출처의 그 서버에 붙는다.
loadFonts();
const demoDiagnosticsPlugin = defineAdminPlugin({
	name: "style",
	diagnoseEntry: (ctx) => {
		if (!("summary" in ctx.collectionSchema.fields)) return [];
		const summary = String(ctx.fields.summary ?? "").trim();
		if (summary === "") {
			return [
				{ id: "summary", label: "요약이 비어 있어요", tone: "neutral", target: { kind: "field", id: "summary" } },
			];
		}
		if (summary.length > 80) {
			return [
				{ id: "summary", label: "요약이 80자를 넘어요", tone: "neutral", target: { kind: "field", id: "summary" } },
			];
		}
		return [];
	},
});
const search = new URLSearchParams(window.location.search);
const demoPlugins =
	search.get("plugins") === "demo" ? [deployPlugin, seoPlugin, mdxPlugin, demoDiagnosticsPlugin] : undefined;
const api = demoApiOf(window.location.search, window.location.origin);
// 개발 서버에서만 브라우저 핀 피드백 툴바(Agentation)를 띄운다(빌드에는 들어가지 않는다).
const DevFeedback = import.meta.env.DEV
	? lazy(() => import("agentation").then((mod) => ({ default: mod.Agentation })))
	: null;
const root = document.getElementById("root");
if (root === null) throw new Error("#root가 없다");
createRoot(root).render(
	<StrictMode>
		<MontiAdminDemo api={api} plugins={demoPlugins} />
		{DevFeedback !== null && (
			<Suspense fallback={null}>
				{/* 오른쪽 아래는 패널의 `저장`과 Monti 버튼, 왼쪽 아래는 사이드바의 `설정` 자리라 비어 있는 상태 줄 가운데에 둔다. */}
				<DevFeedback
					endpoint="http://localhost:4747"
					useHashLocation
					appName="Monti Admin"
					className="right-1/2 bottom-0"
				/>
			</Suspense>
		)}
	</StrictMode>,
);
