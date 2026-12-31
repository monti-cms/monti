import type { ComponentType, ReactNode } from "react";
import type { Block } from "../../data/types.ts";
import type { EditorBodySession } from "./editor-body.ts";

type Attrs = Readonly<Record<string, unknown>>;

/** 코드 글자 위에 덧그리는 장식 하나. 자리는 코드 글(`code`)의 0부터 세는 UTF-16 자리다. */
export interface CodeDecoration {
	from: number;
	to: number;
	/** `data-token` · `data-effect` · `data-code-hidden` · `data-code-wavy`와 안전한 글자색 `style`만 쓰인다. 나머지는 버린다. */
	attrs: Readonly<Record<string, string>>;
}

/** 코드 글과, 바꿀 속성. */
export interface CodeContent {
	content: NonNullable<Block["content"]>;
	attrs: Attrs;
}

/** 본문의 코드 블록 하나를 그리고 고치는 컴포넌트(`codeEditor.Editor`)가 받는 props. */
export interface EditorCodeBlockProps {
	block: Block;
	/** 코드 글. */
	code: string;
	/** 이 블록 안에서 고른 자리. 밖이면 `null`이다. */
	selection: { from: number; to: number } | null;
	/** 고른 글자에 빠짐없이 걸린(빈 선택이면 커서가 놓인) 마크마다의 속성. 속성이 없는 내장 마크는 `true`다. */
	activeMarks: Readonly<Record<string, Attrs | true>>;
	/** 이 편집기에서 코드 블록 안에 걸 수 있는 마크의 `type`들. */
	allowedCodeMarks: readonly string[];
	/** 이 편집기에서 코드 블록 밖의 글에 걸 수 있는 맞춤 마크의 `type`들. */
	allowedProseMarks: readonly string[];
	/** 이 블록이 든 본문. 다른 블록이나 글자를 함께 고칠 때 쓴다. */
	body: EditorBodySession;
	/** 바꿀 속성만 넘긴다(`undefined`면 뺀다). 저장할 수 없는 값이거나 읽기 전용이면 아무것도 바꾸지 않고 `false`다. */
	setAttrs: (patch: Attrs) => boolean;
	/**
	 * 고른 글자에(빈 선택이면 커서가 놓인 그 마크 전체에) 마크를 걸거나 고친다. `attrs`가 `null`이면 뺀다. 걸 수 없는 마크거나 정의에 맞지
	 * 않거나, 고른 것이 이 블록 밖이거나, 읽기 전용이면 아무것도 바꾸지 않고 `false`다.
	 */
	setCodeMark: (type: string, attrs?: Attrs | null) => boolean;
	/**
	 * 코드 글과 속성을 한 번에 바꾼다(`attrs`는 `setAttrs`처럼 합친다). 되돌리기 한 번에 함께 돌아온다. `content`가 글자가 아니거나 걸 수
	 * 없는 마크를 담았거나, 읽기 전용이면 아무것도 바꾸지 않고 `false`다.
	 */
	materialize: (next: CodeContent) => boolean;
	/** 이 블록의 장식을 통째로 바꾼다. `expected`를 주면 지금 코드 · 언어와 다를 때 늦게 온 것으로 보고 버린다. */
	setDecorations: (
		decorations: readonly CodeDecoration[],
		expected?: { code: string; language: string | null },
	) => void;
	/**
	 * 사이트의 마크 하나를 `components[mark.type]`으로 그려 `children`을 감싼다. 컴포넌트가 없거나 그리지 못하면 `children`만 남는다. 같은
	 * 마크에는 같은 객체를 넘긴다.
	 */
	renderMark?: (mark: Attrs & { type: string }, children: ReactNode) => ReactNode;
	/** 바로 바깥 블록의 `type`. 최상위면 `null`이다. */
	parentType: string | null;
	/** 발행본 보기처럼 고칠 수 없는 본문인지. */
	readOnly: boolean;
	/** 본문에서 이 블록을 골랐는지. */
	selected: boolean;
	/** 코드를 고치는 자리. 한 번만 그린다. */
	children: ReactNode;
}

/** 본문의 코드 블록을 그리고 고치는 방법. */
export interface EditorCodeBlockConfig {
	Editor: ComponentType<EditorCodeBlockProps>;
	/**
	 * 코드의 글자가 바뀔 때마다 부른다. `before`의 `from`~`to`가 `inserted`로 바뀌었고, 돌려준 속성은 `setAttrs`처럼 합쳐져 글자와 함께
	 * 되돌아온다. 되돌리기와 `materialize`에서는 부르지 않는다. 오류를 던지거나 저장할 수 없는 값을 돌려주면 글자만 바뀐다.
	 */
	onTextEdit?: (edit: { before: string; from: number; to: number; inserted: string; attrs: Attrs }) => Attrs | null;
	/**
	 * 마크가 없던 코드 블록의 글자에 서식이나 마크를 처음 걸 때 부른다. `block`은 건 뒤의 블록이다. 돌려준 글과 속성은 `materialize`처럼 적히고,
	 * 되돌리기 한 번에 건 마크와 함께 돌아온다. `null`이거나 오류를 던지거나 저장할 수 없는 값이면 마크만 걸린다.
	 */
	onFirstMark?: (edit: { block: Block; allowedCodeMarks: readonly string[] }) => CodeContent | null;
}
