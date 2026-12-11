/** 체크 표시(✓)와 일부 표시(–): `Checkbox`와 메뉴의 체크 행이 같은 그림을 쓴다. 14px 상자에 1.5px 선, 글자색을 따른다. */
export function CheckMark({ mixed = false }: { mixed?: boolean }) {
	return (
		<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
			<path d={mixed ? "M4 7h6" : "M2.3 6.9 5.1 9.7 10.7 4.1"} />
		</svg>
	);
}

/**
 * 16px 체크 상자(4px 모서리)의 모양만: 켜지면 잉크로 채우고 ✓, 일부면 –. 메뉴의 체크 행처럼 상자가 스스로 컨트롤이 아닌 곳에 쓴다.
 * 컨트롤인 상자는 `Checkbox`다.
 */
export function CheckBox({ checked, mixed = false }: { checked: boolean; mixed?: boolean }) {
	const on = checked || mixed;
	return (
		<span className="mt-check" data-checked={on || undefined} aria-hidden="true">
			{on && <CheckMark mixed={mixed} />}
		</span>
	);
}
