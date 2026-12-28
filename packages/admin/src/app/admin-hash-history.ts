import { createHostAwareHistory } from "./host-aware-history.ts";

/**
 * 해시 안의 주소(`#/c/posts?q=a`)로 움직이는 히스토리. 서버 없이 한 페이지로 도는 데모와 카탈로그 스토리가 쓴다.
 * 기본 `createHashHistory`는 해시 뒤에 호스트 `location.search`를 이어 붙여, 호스트 페이지 쿼리(`?scenario=extreme`)와 해시 내부
 * 쿼리를 `?q=a?scenario=extreme`로 깨뜨린다.
 */
export function createAdminHashHistory() {
	return createHostAwareHistory({
		read: () => window.location.hash.slice(1),
		createHref: (href) => `${window.location.pathname}${window.location.search}#${href}`,
	});
}
