import type { ReactNode } from "react";
import { screenModeScript } from "../screen-mode.ts";
import { AdminApp, type AdminAppProps } from "./admin-client.tsx";

export interface AdminPageProps extends AdminAppProps {
	/** 기본 앱 대신 그릴 클라이언트 요소. 플러그인은 함수라 서버에서 넘길 수 없으므로 `<MontiAdmin plugins>`를 감싸 넣는다. */
	children?: ReactNode;
}

/** 관리자를 사이트의 페이지(`app/admin/page.tsx`)로 놓는 서버 컴포넌트. 스타일(`@monti-cms/admin/styles.css`)은 사이트가 가져온다. */
export function AdminPage({ baseUrl, credentials, children }: AdminPageProps) {
	return (
		<>
			<meta name="robots" content="noindex, nofollow" />
			<script>{screenModeScript()}</script>
			{children ?? <AdminApp baseUrl={baseUrl} credentials={credentials} />}
		</>
	);
}
