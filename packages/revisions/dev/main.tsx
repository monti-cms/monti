import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createAdminHashHistory } from "../../admin/src/app/admin-hash-history.ts";
import { MontiAdminApp } from "../../admin/src/app/monti-admin.tsx";
import { scenarioOf } from "../../admin/src/fixtures/scenarios.ts";
import { loadFonts } from "../../admin/src/fonts.ts";
import { memoryTransport } from "../../admin/src/shared/api/memory-client.ts";
import { createAdminQueryClient } from "../../admin/src/shared/api/provider.tsx";
import revisionsAdmin from "../src/admin/index.ts";
import { createDemoClient } from "./memory-revisions.ts";
import "./styles.css";

// 데모 진입점. 관리자 앱에 이력 화면만 얹는다. 데이터는 주소의 `?scenario=default|extreme|empty`로 고르고,
// 오류 화면은 `?fail=revisions.list`처럼 실패시킬 작업을 적어 본다.
loadFonts();
const scenario = scenarioOf(window.location.search);
const client = createDemoClient(scenario, new URLSearchParams(window.location.search).get("fail"));
const queryClient = createAdminQueryClient();
const history = createAdminHashHistory();
// 개발 서버에서만 브라우저 핀 피드백 툴바(Agentation)를 띄운다.
const DevFeedback = import.meta.env.DEV
	? lazy(() => import("agentation").then((mod) => ({ default: mod.Agentation })))
	: null;
const root = document.getElementById("root");
if (root === null) throw new Error("#root가 없다");
createRoot(root).render(
	<StrictMode>
		<MontiAdminApp
			client={client}
			queryClient={queryClient}
			history={history}
			transport={memoryTransport}
			plugins={[revisionsAdmin]}
		/>
		{DevFeedback !== null && (
			<Suspense fallback={null}>
				<DevFeedback endpoint="http://localhost:4747" useHashLocation appName="Monti Revisions" />
			</Suspense>
		)}
	</StrictMode>,
);
