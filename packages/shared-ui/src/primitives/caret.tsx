import { ChevronDown } from "../icons.ts";

/**
 * 목록을 여는 글자 버튼 뒤의 펼침 표시: Carbon `ChevronDown` 12px, `fg-subtle`. 글자와의 간격은 담은 버튼의 간격(6px)이다.
 * `ink`는 글자 색을 따른다(어두운 바탕 위, 나뉜 알약). 텍스트 문자 ▾는 쓰지 않는다.
 */
export function Caret({ ink = false }: { ink?: boolean }) {
	return (
		<span className="mt-caret mt-icon" data-ink={ink || undefined} aria-hidden="true">
			<ChevronDown />
		</span>
	);
}
