import type { ReactNode } from "react";
import config from "@/monti.config";
import "@monti-cms/admin/styles.css";

export const metadata = { title: `관리자 · ${config.name}` };

// 관리자만의 문서. 사이트의 스타일은 여기 없고, 관리자의 스타일은 사이트에 없다. 화면 모드 스크립트가 하이드레이션 전에 `<html>`의
// 속성을 바꾸므로 그 차이를 알리지 않게 한다.
export default function Layout({ children }: { children: ReactNode }) {
	return (
		<html lang="ko" suppressHydrationWarning>
			<body>{children}</body>
		</html>
	);
}
