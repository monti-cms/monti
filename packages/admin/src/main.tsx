import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MontiAdmin } from "./app/monti-admin.tsx";
import { loadFonts } from "./fonts.ts";
import "./styles.css";

// 데모 진입점(`pnpm --filter @monti-cms/admin dev`). 데이터는 주소의 `?scenario=default|extreme|empty`로 고른다.
loadFonts();
const root = document.getElementById("root");
if (root === null) throw new Error("#root가 없다");
createRoot(root).render(
	<StrictMode>
		<MontiAdmin />
	</StrictMode>,
);
