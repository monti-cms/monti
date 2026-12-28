"use client";

import { MontiAdmin } from "@monti-cms/admin";
import revisionsAdmin from "@monti-cms/revisions/admin";

const plugins = [revisionsAdmin];

/** 관리자 앱. 화면 플러그인은 함수라 서버 컴포넌트가 넘길 수 없어 여기서 붙인다. */
export function Admin() {
	return <MontiAdmin baseUrl="/admin/api" basePath="/admin" plugins={plugins} />;
}
