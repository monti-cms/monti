import type { MarkRenderProps, RenderComponentsFor } from "@monti-cms/render";
import { Highlighter, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { BivariantComponent } from "./editor-block-view.ts";

/** 맞춤 마크의 속성을 직접 고치는 컴포넌트(`Editor`)가 받는 props. */
export interface EditorMarkEditorProps<TAttrs = Record<string, unknown>> {
	type: string;
	/** 지금 속성. 아직 걸지 않았으면 필수 속성을 빈 값으로 채운 것이고, 자동으로 채울 수 없는 안쪽 객체 · 목록은 빠져 있다. 이미 걸린 속성이 정의에 맞지 않으면 그 속성도 빠진다. */
	attrs: Partial<TAttrs>;
	/** 고치는 글자 전체에 이 마크가 걸려 있는지. */
	active: boolean;
	/**
	 * 바꿀 속성만 넘겨 마크를 걸거나 고친다(`undefined`면 뺀다). 고치는 글자의 조각마다 정의의 `attrs`로 검사해, 하나라도 맞지 않으면 아무것도
	 * 바꾸지 않고 `false`를 돌려준다. 창은 열린 채라 거듭 부를 수 있다. 창이 닫힌 뒤에 부르면 `false`다.
	 *
	 * `removeEmpty`를 켜고 속성을 비우기만 하면(`patch`의 값이 모두 `undefined`), 비운 뒤 정의에 맞지 않는 조각 가운데 정의에 적힌 속성이
	 * 하나도 남지 않은 조각에서는 마크를 뺀다. 정의에 없는 속성은 남은 것으로 치지 않는다.
	 */
	apply: (patch: Partial<TAttrs>, options?: { removeEmpty?: boolean }) => boolean;
	/** 마크를 빼고 창을 닫는다. */
	remove: () => void;
	/** 창을 닫고 본문으로 돌아간다. */
	close: () => void;
}

/** 맞춤 마크를 걸 수 있는 곳: 코드 블록 밖의 글, 코드 블록 안의 글자, 둘 다. */
export type MarkScope = "prose" | "code" | "both";

/** 편집기에서 맞춤 마크 하나를 보이고 고치는 방법. */
export interface EditorMarkConfig<TAttrs = Record<string, unknown>> {
	/** 단추의 아이콘. 없으면 기본 마크 아이콘(`Highlighter`)이다. */
	icon?: LucideIcon;
	/** 말풍선, `더 보기` 항목, 카드에 쓰는 이름. 없으면 마크의 `type`이다. */
	label?: string;
	/** 자동 폼 대신 쓰는 속성 편집 UI. 그리지 못하면 자동 폼이 대신한다. 속성 정의가 없는 마크에서는 쓰지 않는다. */
	Editor?: ComponentType<EditorMarkEditorProps<TAttrs>>;
	/** 걸 수 있는 곳(기본 `"prose"`). `"code"`는 코드 블록 안에서만, `"both"`는 두 곳 모두에서 건다. */
	scope?: MarkScope;
}

type AnyMarkConfig = Omit<EditorMarkConfig, "Editor"> & { Editor?: BivariantComponent<EditorMarkEditorProps> };

/** 마크 `type`마다의 아이콘 · 이름 · 편집 UI. 없는 마크는 기본 아이콘과 `type`, 자동 폼을 쓴다. */
export type EditorMarkConfigs = Readonly<Record<string, AnyMarkConfig | undefined>>;

type DefinitionShape = { readonly type: string; readonly attrs?: unknown };

type AttrsOf<D extends DefinitionShape> =
	RenderComponentsFor<readonly [], readonly [D]> extends Readonly<
		Record<D["type"], ComponentType<MarkRenderProps<infer A>>>
	>
		? A
		: Record<string, unknown>;

/** `monti.config.ts`의 `marks` 정의에 있는 `type`만 받고, `Editor`가 받을 `attrs` 타입을 추론한 `EditorMarkConfigs`. */
export type EditorMarkConfigsFor<TMarks extends readonly DefinitionShape[]> = {
	readonly [D in TMarks[number] as D["type"]]?: EditorMarkConfig<AttrsOf<D>>;
};

/** 마크 `type`을 보일 아이콘과 이름, 전용 `Editor`. */
export function markLook(configs: EditorMarkConfigs = {}, type: string) {
	const config = Object.hasOwn(configs, type) ? configs[type] : undefined;
	return { icon: config?.icon ?? Highlighter, label: config?.label?.trim() || type, Editor: config?.Editor };
}

/** 마크 `type`을 걸 수 있는 곳. */
export const markScope = (configs: EditorMarkConfigs = {}, type: string): MarkScope =>
	(Object.hasOwn(configs, type) ? configs[type]?.scope : undefined) ?? "prose";
