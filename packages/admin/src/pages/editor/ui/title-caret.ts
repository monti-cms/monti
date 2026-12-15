/** 줄바꿈 자리를 정하는 속성. 같은 값을 준 칸에서는 글이 같은 곳에서 접힌다. */
const WRAPPING = [
	"font",
	"letter-spacing",
	"word-break",
	"overflow-wrap",
	"padding",
	"border-width",
	"box-sizing",
	"text-indent",
];

/** 여러 줄로 접힌 입력칸에서 커서가 보이는 마지막 줄에 있는지. 입력칸은 접힌 줄을 알려 주지 않아, 같은 모양의 칸에 글을 넣어 잰다. */
export function isOnLastLine(field: HTMLTextAreaElement): boolean {
	const { value, selectionStart, selectionEnd } = field;
	if (selectionStart !== selectionEnd) return false;
	if (selectionEnd === value.length) return true;
	const copy = document.createElement("div");
	const look = getComputedStyle(field);
	for (const name of WRAPPING) copy.style.setProperty(name, look.getPropertyValue(name));
	copy.style.setProperty("width", `${field.offsetWidth}px`);
	copy.style.setProperty("white-space", "pre-wrap");
	copy.style.setProperty("position", "absolute");
	copy.style.setProperty("visibility", "hidden");
	const caret = document.createElement("span");
	const end = document.createElement("span");
	copy.append(value.slice(0, selectionEnd), caret, value.slice(selectionEnd), end);
	document.body.append(copy);
	const last = caret.offsetTop === end.offsetTop;
	copy.remove();
	return last;
}
