import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { MontiAdmin } from "./app/monti-admin.tsx";
import { loadFonts } from "./fonts.ts";
import "./styles.css";

// 데모 진입점(`pnpm --filter @monti-cms/admin dev`). 데이터는 주소의 `?scenario=default|extreme|empty`로,
// 응답 지연은 `?delay=<ms>`로 고른다.
loadFonts();
// 개발 서버에서만 브라우저 핀 피드백 툴바(Agentation)를 띄운다(빌드에는 들어가지 않는다).
const DevFeedback = import.meta.env.DEV
	? lazy(() => import("agentation").then((mod) => ({ default: mod.Agentation })))
	: null;
const root = document.getElementById("root");
if (root === null) throw new Error("#root가 없다");
createRoot(root).render(
	<StrictMode>
		<MontiAdmin />
		{DevFeedback !== null && (
			<Suspense fallback={null}>
				<DevFeedback endpoint="http://localhost:4747" useHashLocation appName="Monti Admin" />
			</Suspense>
		)}
	</StrictMode>,
);
