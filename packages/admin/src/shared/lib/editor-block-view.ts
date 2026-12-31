import type { BlockRenderProps, RenderComponentsFor } from "@monti-cms/render";
import type { Component, ComponentType, ReactNode } from "react";

/** 편집기 본문에서 맞춤 블록을 직접 고치는 컴포넌트가 받는 props. 블로그 컴포넌트의 props에 편집 동작을 더한 것이다. */
export interface EditorBlockViewProps<TAttrs = Record<string, unknown>>
	extends Omit<BlockRenderProps<TAttrs>, "headingId"> {
	/**
	 * 바꿀 속성만 넘긴다(`undefined`면 뺀다). 넘기지 않은 속성은 그대로 남는다. 정의의 `attrs`에 맞지 않거나 읽기 전용이면 아무것도 바꾸지
	 * 않고 `false`를 돌려준다.
	 */
	setAttrs: (patch: Partial<TAttrs>) => boolean;
	/** 발행본 보기처럼 고칠 수 없는 본문인지. */
	readOnly: boolean;
	/** 본문에서 이 블록을 골랐는지. */
	selected: boolean;
	/** 커서나 고른 것이 든 직계 자식의 차례. 없거나 읽기 전용이면 `null`이다. */
	childAt?: number | null;
	/** `index`번째 직계 자식의 편집 자리로 커서와 초점을 옮긴다. 범위 밖이면 `false`다. 자식을 담지 않는 블록이거나 읽기 전용이면 이 함수도 없다. */
	focusChild?: (index: number) => boolean;
	/**
	 * 끝에 자식을 더한다. `type`이 없으면 정의의 `children` 가운데 더할 수 있는 첫 종류다. `attrs`를 적지 않은 자식에 필수 속성이나 파일이
	 * 필요하면 입력 창을 먼저 열고 `true`를 돌려준다. `attrs`를 적으면(맞춤 블록과 내장 `codeBlock`) 창을 열지 않고 검사해 바로 넣는다. `ownPatch`는 자식이 들어갈 때 이
	 * 블록의 속성도 함께 바꾼다. 어느 하나라도 정의에 맞지 않거나, `attrs` 없이는 넣을 수 없는 종류거나, 중첩할 수 있는 깊이를 넘으면 아무것도 바꾸지 않고 `false`다.
	 * 정의에 `children`이 없거나 읽기 전용이면 이 함수도 없다.
	 */
	addChild?: (type?: string, attrs?: Record<string, unknown>, ownPatch?: Partial<TAttrs>) => boolean;
	/**
	 * `index`번째 직계 자식(맞춤 블록이나 내장 `codeBlock`)의 속성을 `patch`만큼 바꾸고, `ownPatch`가 있으면 이 블록의 속성도 함께 바꾼다. 되돌리기 한 번에 함께
	 * 돌아온다. 범위 밖이거나 어느 하나라도 정의에 맞지 않으면 아무것도 바꾸지 않고 `false`다.
	 */
	setChildAttrs?: (index: number, patch: Record<string, unknown>, ownPatch?: Partial<TAttrs>) => boolean;
	/** `index`번째 직계 자식을 지우고, `ownPatch`가 있으면 이 블록의 속성도 함께 바꾼다. 규칙은 `setChildAttrs`와 같다. */
	removeChild?: (index: number, ownPatch?: Partial<TAttrs>) => boolean;
	/** 이 블록을 지운다. 읽기 전용이면 아무 일도 하지 않는다. */
	remove: () => void;
	/** 바로 바깥의 맞춤 블록을 고른다. 바깥에 맞춤 블록이 없거나 읽기 전용이면 이 함수도 없다. */
	selectOuter?: () => void;
}

/** props의 속성 타입이 저마다 다른 컴포넌트들을 한 맵에 담는 모양. */
export type BivariantComponent<P> =
	| { bivariant(props: P): ReactNode | Promise<ReactNode> }["bivariant"]
	| (new (
			props: never,
			context?: unknown,
	  ) => Component<unknown>);

/** 블록 `type`마다의 편집기 전용 컴포넌트. 없는 블록은 블로그의 `components`로 그린다. */
export type EditorBlockComponents = Readonly<Record<string, BivariantComponent<EditorBlockViewProps> | undefined>>;

type DefinitionShape = { readonly type: string; readonly attrs?: unknown };

type AttrsOf<D extends DefinitionShape> =
	RenderComponentsFor<readonly [D]> extends Readonly<Record<D["type"], ComponentType<BlockRenderProps<infer A>>>>
		? A
		: Record<string, unknown>;

/** `monti.config.ts`의 `blocks` 정의에서 블록마다 받을 `attrs` 타입을 추론한 `EditorBlockComponents`. */
export type EditorBlockComponentsFor<TBlocks extends readonly DefinitionShape[]> = {
	[D in TBlocks[number] as D["type"]]?: ComponentType<EditorBlockViewProps<AttrsOf<D>>>;
};
