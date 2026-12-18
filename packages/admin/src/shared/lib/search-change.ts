/** 주소 검색값을 바꿀 때의 방법. 자동 보정처럼 사람이 한 일이 아니면 `replace`로 기록을 덮어 뒤로 가기가 보정 전 주소로 돌아가지 않게 한다. */
export interface SearchChangeOptions {
	replace?: boolean;
}
