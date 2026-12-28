import { type AdminAddress, hashHrefOf } from "../shared/lib/admin-address.ts";
import type { createAdminRouter } from "./routes.tsx";

/** 라우터에 이은 주소. `basePath`가 없으면 해시로 움직이는 관리자다. */
export function createRouterAddress(router: ReturnType<typeof createAdminRouter>, basePath?: string): AdminAddress {
	const base = basePath ?? "";
	return {
		hrefOf: basePath === undefined ? hashHrefOf : (path) => (path === "/" ? base || "/" : `${base}${path}`),
		// 라우터는 `href`에서 관리자의 경로를 떼고 읽는다. 붙여 주지 않으면 `basePath`가 `/media`일 때 `/media`가 첫 화면으로 풀린다.
		// 플러그인이 준 객체를 그대로 펼치지 않는다. 섞인 `href` 같은 값이 검사한 자리를 덮는다.
		navigate: (path, options) => void router.navigate({ href: `${base}${path}`, replace: options?.replace }),
	};
}
