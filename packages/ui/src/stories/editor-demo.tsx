// 편집기 부품 스토리가 같이 쓰는 본문 종이와 예시 그림 · 블록 목록 · 재는 도우미. 부품 코드는 이 파일을 가져오지 않는다.

import {
	Asterisk,
	Heading1,
	Heading2,
	Heading3,
	Image,
	List,
	ListChecks,
	ListOrdered,
	type LucideIcon,
	Minus,
	Paperclip,
	Pilcrow,
	SquareCode,
	Table2,
	TextQuote,
} from "lucide-react";
import type { ReactNode, Ref } from "react";

/** 본문이 서는 흰 종이. 왼쪽 여백은 블록 손잡이, 오른쪽 여백은 표의 `+` 띠가 설 자리다. */
export function Paper({ label, children, ref }: { label?: string; children: ReactNode; ref?: Ref<HTMLDivElement> }) {
	return (
		<section data-monti-surface="block" className="max-w-200 rounded-block bg-block px-18 py-8 text-ink">
			{label ? <h3 className="mb-4 text-ink-soft text-type-label">{label}</h3> : null}
			<div ref={ref}>{children}</div>
		</section>
	);
}

/** 읽기 본문 글자(16/28). */
export const PROSE = "m-0 text-base leading-7";

/** 본문 이미지 대신 쓰는 풍경 그림. 토큰 색만 써서 밝게 · 어둡게 모두 선다. */
export function DemoImage({ label }: { label: string }) {
	return (
		<svg
			role="img"
			aria-label={label}
			viewBox="0 0 640 300"
			preserveAspectRatio="xMidYMid slice"
			className="block h-auto w-full rounded-block bg-fill"
		>
			<circle cx="470" cy="92" r="38" className="fill-brand" />
			<path d="M0 220 150 96l120 104 96-70 274 170H0Z" className="fill-tonal" />
			<path d="M0 262c120-44 236-32 330-8s214 22 310-14v80H0Z" className="fill-line-strong" />
		</svg>
	);
}

/** 상태 이름과 그 모습 한 줄. */
export function StateRow({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex min-h-8 items-center gap-4">
			<span className="w-24 flex-none text-ink-soft text-type-label">{label}</span>
			<div className="min-w-0 flex-1">{children}</div>
		</div>
	);
}

let made = 0;
/** 새로 넣은 블록 · 행 · 열의 이름. */
export const newId = () => `new-${++made}`;

/** 올리는 중인 사진의 미리보기. 실제 화면의 `blob:` 주소 자리다. */
export const PHOTO = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="300" viewBox="0 0 640 300"><path fill="#c9d8dc" d="M0 0h640v300H0z"/><circle cx="160" cy="84" r="34" fill="#f3e3b3"/><path fill="#7f9a86" d="M0 230 190 110l130 90 120-80 200 150v30H0z"/><path fill="#4f6d72" d="M0 258c130-30 250-20 340-2s200 14 300-16v60H0z"/></svg>',
)}`;

/** TipTap이 본문 요소에 다는 속성과 같다. */
export const EDITABLE = {
	role: "textbox",
	"aria-label": "본문",
	"aria-multiline": true,
	contentEditable: true,
	suppressContentEditableWarning: true,
} as const;

export interface Command {
	group: string;
	label: string;
	icon: LucideIcon;
	hint?: string;
}

/** 본문에 넣는 블록. 슬래시 메뉴와 손잡이의 전환 메뉴가 같이 쓴다. */
export const COMMANDS: Command[] = [
	{ group: "기본", label: "문단", icon: Pilcrow },
	{ group: "기본", label: "제목 1", icon: Heading1, hint: "#" },
	{ group: "기본", label: "제목 2", icon: Heading2, hint: "##" },
	{ group: "기본", label: "제목 3", icon: Heading3, hint: "###" },
	{ group: "기본", label: "목록", icon: List, hint: "-" },
	{ group: "기본", label: "번호 목록", icon: ListOrdered, hint: "1." },
	{ group: "기본", label: "할 일 목록", icon: ListChecks, hint: "[]" },
	{ group: "기본", label: "인용", icon: TextQuote, hint: ">" },
	{ group: "기본", label: "구분선", icon: Minus, hint: "---" },
	{ group: "미디어", label: "이미지", icon: Image },
	{ group: "미디어", label: "파일", icon: Paperclip },
	{ group: "고급", label: "코드 블록", icon: SquareCode, hint: "```" },
	{ group: "고급", label: "표", icon: Table2 },
	{ group: "고급", label: "각주", icon: Asterisk },
];

/** 버튼이 실제로 눌리는 크기: 자기 크기와 투명 누름 영역 중 큰 쪽. */
export function hitSize(button: HTMLElement) {
	const boxes = [button, ...button.querySelectorAll<HTMLElement>('[data-slot="touch-target"]')].map((el) =>
		el.getBoundingClientRect(),
	);
	return Math.min(Math.max(...boxes.map((b) => b.width)), Math.max(...boxes.map((b) => b.height)));
}
