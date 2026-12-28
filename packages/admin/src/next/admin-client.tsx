"use client";

import { MontiAdmin, type MontiAdminProps } from "../app/monti-admin.tsx";

/** 서버 컴포넌트에서 넘길 수 있는(직렬화되는) 옵션만 받는 관리자 앱. */
export type AdminAppProps = Pick<MontiAdminProps, "baseUrl" | "basePath" | "credentials">;

export function AdminApp({ baseUrl, basePath, credentials }: AdminAppProps) {
	return <MontiAdmin baseUrl={baseUrl} basePath={basePath} credentials={credentials} />;
}
