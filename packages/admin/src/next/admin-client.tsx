"use client";

import adminPlugins from "@monti-cms/admin/plugins";
import { MontiAdmin, type MontiAdminProps } from "../app/monti-admin.tsx";

// 플러그인 목록은 상대 경로가 아니라 공개 이름으로 가져온다. `withMonti`가 이 이름을 `.monti/admin-plugins.ts`로 바꿔 잇는다.

/** 서버 컴포넌트에서 넘길 수 있는(직렬화되는) 옵션만 받는 관리자 앱. */
export type AdminAppProps = Pick<MontiAdminProps, "baseUrl" | "basePath" | "credentials">;

export function AdminApp({ baseUrl, basePath, credentials }: AdminAppProps) {
	return <MontiAdmin baseUrl={baseUrl} basePath={basePath} credentials={credentials} plugins={adminPlugins} />;
}
