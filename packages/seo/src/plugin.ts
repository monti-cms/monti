import type { Plugin } from "@monti-cms/core";

/**
 * `monti.config.ts`의 `plugins`에 등록하는 표시 플러그인. 서버에 더하는 것은 없고, `withMonti`와 `monti prepare`가 이 이름의
 * 패키지에서 관리자 화면(`./admin`)과 스타일(`./admin.css`)을 찾아 잇는다.
 */
export function seo(): Plugin {
	return { name: "@monti-cms/seo" };
}
