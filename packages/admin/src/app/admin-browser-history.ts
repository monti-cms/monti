import { isSafeInnerPath } from "../shared/lib/inner-path.ts";
import { createHostAwareHistory } from "./host-aware-history.ts";

/**
 * 관리자가 놓인 브라우저 경로를 끝 슬래시 없이, 주소창에 적히는 모양(퍼센트 인코딩)으로 돌려준다. 사이트 루트(`""`, `"/"`)는 `""`다.
 * 이 사이트의 순수한 경로가 아니면 오류를 던진다.
 */
export function normalizeAdminBasePath(basePath: string): string {
	if (basePath === "" || basePath === "/") return "";
	if (!isSafeInnerPath(basePath) || /\/\/|[?#]/.test(basePath))
		throw new Error("안전하지 않은 basePath다: `/admin`처럼 이 사이트 안의 경로만 쓸 수 있다");
	return new URL(basePath, "http://monti.invalid").pathname.replace(/\/$/, "");
}

/** 브라우저의 경로와 쿼리(`/admin/c/posts?q=a`)로 움직이는 히스토리. 관리자가 놓인 경로는 라우터의 `basepath`가 떼고 붙인다. */
export function createAdminBrowserHistory() {
	return createHostAwareHistory({ read: () => `${window.location.pathname}${window.location.search}` });
}
