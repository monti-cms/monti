import type { Block, Doc } from "../../data/types.ts";

// 본문 전체를 다루는 일: 여러 블록과 글자를 한 번에 고치고, 블록으로 옮겨 가고, 다음에 고를 것을 묻는다.

type Attrs = Readonly<Record<string, unknown>>;

/** 본문에서 이어진 글자의 자리. 문서가 바뀌면 더는 맞지 않는다. */
export interface BodyRange {
	from: number;
	to: number;
}

/** 본문을 한 번에 고치는 일. 되돌리기 한 번에 모두 함께 돌아온다. */
export interface AtomicBodyEdit {
	/** 속성만 바꿀 코드 블록들(`attrs`는 `setAttrs`처럼 합친다). `content`를 주면 코드 글도 바꾼다. */
	codeBlocks?: readonly { id: string; attrs: Attrs; content?: NonNullable<Block["content"]> }[];
	/** 코드 블록 밖의 글자에 걸 맞춤 마크. 이미 걸린 글자에서는 `attrs`를 합치고, `null`이면 마크를 뺀다. */
	mark?: BodyRange & { type: string; attrs: Attrs | null };
}

/** 본문의 다른 곳(`token`으로 약속한 것)을 고르기를 기다린다. 고른 것은 그것을 그린 컴포넌트가 받아 처리한다. */
export interface PickTargetMode {
	kind: "pick-target";
	token: string;
	range: BodyRange;
	/** 판 아래 막대에 보일 안내. */
	label: string;
	cancelLabel?: string;
	/** 고르지 않고 끝났다(취소, 본문이 바뀜, 화면이 바뀜). */
	onCancel?: () => void;
}

/** 코드 블록 밖의 글자를 고르기를 기다린다. 마우스는 떼는 순간, 글쇠는 Enter나 막대의 단추로 고른다. */
export interface PickProseMode {
	kind: "pick-prose";
	label: string;
	/** 막대에서 고른 글자를 확정하는 단추. */
	actionLabel?: string;
	cancelLabel?: string;
	onPick: (range: BodyRange) => void;
	onCancel?: () => void;
}

export type BodyMode = PickTargetMode | PickProseMode;

/** 본문 하나를 다루는 손잡이. 문서와 모드는 읽는 순간의 것이다. */
export interface EditorBodySession {
	/** 이 본문의 이름. 본문 칸의 `data-code-scope`에도 적혀, 같은 화면의 다른 본문과 가른다. */
	scope: string;
	/** 지금 본문. */
	readonly doc: Doc;
	/** 번역 글에서 원문 블록 `id`에 이어진 번역 블록 `id`. 원문 글이면 `{}`, 아직 읽지 못했으면 없다. */
	blockLinks?: Readonly<Record<string, string>>;
	/** 맞춤 마크 `type`이 걸린 자리들. 굵게 같은 서식으로 조각이 나뉘어도 속성이 같고 이어져 있으면 하나다. */
	marksOf: (type: string) => readonly (BodyRange & { attrs: Attrs })[];
	/** 본문을 한 번에 고친다. 하나라도 저장할 수 없는 값이거나 읽기 전용이면 아무것도 바꾸지 않고 `false`다. */
	applyEdit: (edit: AtomicBodyEdit) => boolean;
	/**
	 * 블록을 화면에 들인다. 블록에서 `monti:reveal` 이벤트(`detail`)가 바깥으로 퍼지므로, 그것을 가린 컴포넌트는 듣고 펼친다. 블록 안에
	 * `data-reveal` 요소가 있으면 그리로, 없으면 블록으로 스크롤한다. 이 본문에 없는 블록이면 `false`다.
	 */
	revealBlock: (blockId: string, detail?: Attrs) => boolean;
	/** 지금 기다리는 것. */
	mode: BodyMode | null;
	/** 고르기를 기다리기 시작한다. 읽기 전용이거나 번역 블록을 잇는 중이면 시작하지 않는다. */
	startMode: (mode: BodyMode) => void;
	/** `onCancel`을 부르지 않고 끝낸다. */
	endMode: () => void;
}

/** 본문에서 찾은 확인할 것 하나. */
export interface BodyDiagnostic {
	/** 같은 마크의 진단끼리 겹치지 않는 이름. */
	id: string;
	label: string;
	/** 오른쪽 칸에 색으로 보일 짧은 갈래 이름(`끊긴 코드 연결` 등). 발행 확인 창의 묶음 이름으로도 쓴다. */
	tag?: string;
	detail?: string;
	tone?: "neutral" | "warning";
	/** 고르면 옮겨 갈 블록. */
	blockId?: string;
	/** 남은 채 발행하려 하면 한 번 더 묻는다. */
	warnOnPublish?: boolean;
}

export interface BodyDiagnoseContext {
	doc: Doc;
	blockLinks?: Readonly<Record<string, string>>;
	/** `blockLinks`를 다 읽었는지. 원문 글이면 늘 참이다. */
	blockLinksLoaded: boolean;
}
