import { SETTINGS_PREFIX } from "./shared/settings/keys.ts";

/**
 * 첫 그림 전에 화면 모드를 거는 스크립트의 글: 이 브라우저에 저장한 모드(`monti.admin.screenMode`), 없으면 시스템의 모드를
 * html의 `data-theme`에 건다. 사이트가 관리자 페이지의 `<head>`에 넣는다(서버는 브라우저의 저장소를 읽을 수 없다).
 */
export function screenModeScript(): string {
	const key = JSON.stringify(`${SETTINGS_PREFIX}screenMode`);
	return `(function(){var m;try{m=JSON.parse(localStorage.getItem(${key}))}catch(e){}if(m!=="light"&&m!=="dark")m=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",m);document.documentElement.style.colorScheme=m})();`;
}
