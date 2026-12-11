/**
 * 일하는 중이라는 표시: 옆 글자의 잉크색 고리, 4분의 1이 열려 있고 1초에 한 바퀴(움직임을 줄이면 3초).
 * 장식이다(`aria-hidden`): 무슨 일인지는 옆의 말이 알린다. `Button`, `SplitButton`, `TextButton`은 `loading`인 동안 스스로 보인다.
 * `md` 14px, `sm` 12px(작은 버튼), `text`는 옆 글자 잉크 높이(0.85em).
 */
export function Spinner({ size = "md" }: { size?: "md" | "sm" | "text" }) {
	return <span className="mt-spinner" data-size={size} aria-hidden="true" />;
}
