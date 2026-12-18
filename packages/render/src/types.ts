import type { Block, Doc } from "@monti-cms/core";
import type { Component, ComponentType, ReactNode } from "react";

/** `@monti-cms/core`의 `Block["content"]`에서 도출한 인라인·마크 타입. */
export type Inline = NonNullable<Block["content"]>[number];
export type Mark = NonNullable<Extract<Inline, { type: "text" }>["marks"]>[number];

/** `image`·`file`·다중 미디어 블록이 참조하는 미디어 항목. `core`의 `MediaItem`과 호환된다. */
export interface RenderMedia {
	id: string;
	url: string;
	filename?: string;
	width?: number | null;
	height?: number | null;
}

/** 목차 항목 하나. */
export interface TocItem {
	id: string;
	level: number;
	text: string;
}

/** `tocOf` 옵션. */
export interface TocOptions {
	/** 한 페이지에 문서를 여러 개 띄울 때 DOM ID 충돌을 피하기 위한 접두어. */
	idPrefix?: string;
}

/** 블록 컴포넌트가 받는 props. */
export interface BlockRenderProps<TAttrs = Record<string, unknown>, TChildren = ReactNode> {
	kind: "block";
	type: string;
	attrs: TAttrs;
	children: TChildren;
	block: Block;
	/** `block.attrs?.mediaId`에 대응하고 안전 URL 검사를 통과한 미디어 항목. */
	media?: RenderMedia;
	/** `block.attrs?.mediaIds`에 대응하고 안전 URL 검사를 통과한 미디어 목록(`mediaIds`가 없으면 `undefined`). */
	mediaList?: RenderMedia[];
	/** `heading` 블록에 할당된 결정적 `id`. */
	headingId?: string;
}

/** 마크 컴포넌트가 받는 props. */
export interface MarkRenderProps<TAttrs = Record<string, unknown>> {
	kind: "mark";
	type: string;
	attrs: TAttrs;
	children: ReactNode;
	mark: Mark;
}

/** 블록과 마크 컴포넌트가 공통으로 받는 판별 유니온 props. */
export type RenderComponentProps<TAttrs = Record<string, unknown>> = BlockRenderProps<TAttrs> | MarkRenderProps<TAttrs>;

type BivariantFunctionComponent<TProps> = {
	bivariant(props: TProps): ReactNode | Promise<ReactNode>;
}["bivariant"];

type CustomClassComponent = new (props: never, context?: unknown) => Component<unknown>;

type CustomRenderComponent = BivariantFunctionComponent<RenderComponentProps> | CustomClassComponent;

type BuiltInBlockPropsMap = {
	paragraph: BlockRenderProps;
	heading: BlockRenderProps<{ level?: number }>;
	codeBlock: BlockRenderProps<{ language?: string }, string>;
	footnote: BlockRenderProps;
	bulletList: BlockRenderProps;
	orderedList: BlockRenderProps<{ start?: number }>;
	checklist: BlockRenderProps;
	listItem: BlockRenderProps<{ checked?: boolean }>;
	quote: BlockRenderProps;
	divider: BlockRenderProps;
	image: BlockRenderProps<{
		mediaId?: string;
		src?: string;
		alt?: string;
		caption?: string;
		decorative?: boolean;
		align?: "left" | "center" | "right";
		width?: number;
		widthPercent?: number;
	}>;
	file: BlockRenderProps<{ mediaId?: string; url?: string; label?: string }>;
	table: BlockRenderProps<{ header?: boolean; rows?: unknown; colWidths?: number[] }>;
};

type BuiltInMarkPropsMap = {
	bold: MarkRenderProps;
	italic: MarkRenderProps;
	underline: MarkRenderProps;
	strike: MarkRenderProps;
	code: MarkRenderProps;
	sup: MarkRenderProps;
	sub: MarkRenderProps;
	link: MarkRenderProps<{ href: string }>;
};

type BuiltInRenderComponents = {
	[K in keyof BuiltInBlockPropsMap]?: ComponentType<BuiltInBlockPropsMap[K]>;
} & {
	[K in keyof BuiltInMarkPropsMap]?: ComponentType<BuiltInMarkPropsMap[K]>;
};

export type RenderComponents = BuiltInRenderComponents & Readonly<Record<string, CustomRenderComponent | undefined>>;

/**
 * `core`의 `validateDoc`은 Zod로 검사만 하고 저장 JSON을 변환하지 않으므로,
 * Zod 스키마의 입력 타입(`_input` / `_zod.input`)을 우선 추론해 `.transform()`·`.default()`와도 일치시킨다.
 */
type InferSchemaInput<T> = T extends { readonly _input: infer I }
	? I extends Record<string, unknown>
		? I
		: Record<string, unknown>
	: T extends { readonly _zod: { readonly input: infer I } }
		? I extends Record<string, unknown>
			? I
			: Record<string, unknown>
		: T extends { parse(data: unknown): infer O }
			? O extends Record<string, unknown>
				? O
				: Record<string, unknown>
			: Record<string, unknown>;

type DefinitionAttrs<D> = D extends { readonly attrs?: infer S }
	? [Exclude<S, undefined>] extends [never]
		? Record<string, unknown>
		: InferSchemaInput<Exclude<S, undefined>>
	: Record<string, unknown>;

type DefinitionShape = { readonly type: string; readonly attrs?: unknown };

type CustomBlockPropsByKey<TBlocks extends readonly DefinitionShape[]> = {
	[D in TBlocks[number] as D["type"]]: BlockRenderProps<
		DefinitionAttrs<D>,
		D["type"] extends "codeBlock" ? string : ReactNode
	>;
};

type CustomMarkPropsByKey<TMarks extends readonly DefinitionShape[]> = {
	[D in TMarks[number] as D["type"]]: MarkRenderProps<DefinitionAttrs<D>>;
};

type BlockPropsFor<K extends string, TBlocks extends readonly DefinitionShape[]> = K extends keyof BuiltInMarkPropsMap
	? never
	: K extends keyof CustomBlockPropsByKey<TBlocks>
		? CustomBlockPropsByKey<TBlocks>[K]
		: K extends keyof BuiltInBlockPropsMap
			? BuiltInBlockPropsMap[K]
			: never;

type MarkPropsFor<K extends string, TMarks extends readonly DefinitionShape[]> = K extends keyof BuiltInBlockPropsMap
	? never
	: K extends keyof CustomMarkPropsByKey<TMarks>
		? CustomMarkPropsByKey<TMarks>[K]
		: K extends keyof BuiltInMarkPropsMap
			? BuiltInMarkPropsMap[K]
			: never;

type CustomKeys<TBlocks extends readonly DefinitionShape[], TMarks extends readonly DefinitionShape[]> =
	| TBlocks[number]["type"]
	| TMarks[number]["type"];

type BuiltInKeys = keyof BuiltInBlockPropsMap | keyof BuiltInMarkPropsMap;

/** `monti.config.ts`의 `blocks`·`marks` 정의에서 커스텀 컴포넌트 키와 `attrs` 입력 타입을 추론한다. 사용자 블록·마크가 같은 이름을 공유하면 `kind` 판별 유니온을 만든다. */
export type RenderComponentsFor<
	TBlocks extends readonly DefinitionShape[] = readonly [],
	TMarks extends readonly DefinitionShape[] = readonly [],
> = {
	[K in CustomKeys<TBlocks, TMarks>]: ComponentType<BlockPropsFor<K, TBlocks> | MarkPropsFor<K, TMarks>>;
} & {
	[K in Exclude<BuiltInKeys, CustomKeys<TBlocks, TMarks>>]?: ComponentType<
		BlockPropsFor<K, TBlocks> | MarkPropsFor<K, TMarks>
	>;
};

export interface MontiDocProps {
	doc: Doc;
	/** `MediaItem[]` 배열, `Map<string, RenderMedia>`, 또는 `{ [id]: RenderMedia }` 객체. */
	media?: readonly RenderMedia[] | ReadonlyMap<string, RenderMedia> | Readonly<Record<string, RenderMedia>>;
	/** 내장 블록·마크를 덮어쓰거나 사용자 정의 블록·마크를 그릴 통합 React 컴포넌트 맵. */
	components?: RenderComponents;
	/** 한 페이지에 `<MontiDoc />`를 여러 개 띄울 때 제목·각주 ID 앞에 붙일 접두어. */
	idPrefix?: string;
	/** 각주 돌아가기 링크의 `aria-label` 문구(기본 `"본문으로 돌아가기"`). */
	footnoteBackLabel?: string;
}
