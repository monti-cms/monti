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
	/**
	 * 끝에 자식을 더한다. `type`이 없으면 정의의 `children` 가운데 더할 수 있는 첫 종류다. 필수 속성이 있는 자식은 입력 창을 먼저 연다. 더할 수
	 * 있는 자식이 없거나 읽기 전용이면 이 함수도 없다.
	 */
	addChild?: (type?: string) => void;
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
