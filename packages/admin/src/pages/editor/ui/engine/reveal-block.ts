// 본문의 블록을 화면에 들인다. 블록을 가린 것(닫힌 접기 · 다른 탭)은 이벤트를 듣고 스스로 펼친다.

/** 가려진 블록을 펼치라고 알리는 이벤트. 블로그의 코드 연결도 같은 이름을 쓴다. */
const REVEAL = "monti:reveal";

/** `root` 안의 블록 `id`에서 펼치라고 알리고, 펼쳐진 다음 프레임에 그리로 스크롤한다. 없으면 `false`다. */
export function revealBlock(root: HTMLElement, id: string, detail: Readonly<Record<string, unknown>> = {}): boolean {
	const block = root.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`);
	if (!block) return false;
	const from = block.querySelector('[data-slot="code-editor-frame"]') ?? block;
	from.dispatchEvent(new CustomEvent(REVEAL, { bubbles: true, detail }));
	requestAnimationFrame(() => {
		if (block.isConnected) (block.querySelector("[data-reveal]") ?? block).scrollIntoView({ block: "center" });
	});
	return true;
}
