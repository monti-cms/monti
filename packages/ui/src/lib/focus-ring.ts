/**
 * 키보드 초점 고리. shared-ui의 `focusRing`과 같은 글자다(그쪽은 패키지 밖으로 내보내지 않는다).
 * 그림자(`shadow-1`/`shadow-2`)와 겹치지 않도록 box-shadow가 아닌 outline으로 그리고, 꺼진 컨트롤에는 그리지 않는다.
 */
export const focusRing =
	"focus-visible:not-data-disabled:outline-2 focus-visible:not-data-disabled:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus";
