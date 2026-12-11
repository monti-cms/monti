import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MontiAdmin } from "./app/monti-admin.tsx";
import "./styles.css";

// 개발용 진입점(`pnpm --filter @monti-cms/admin dev`).
const root = document.getElementById("root");
if (root === null) throw new Error("#root가 없다");
createRoot(root).render(
	<StrictMode>
		<MontiAdmin />
	</StrictMode>,
);
