import type { MarkRenderProps, RenderComponentsFor } from "@monti-cms/render";
import { Highlighter, type LucideIcon } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import type { Doc } from "../../data/types.ts";
import type { BivariantComponent } from "./editor-block-view.ts";
import type { BodyDiagnoseContext, BodyDiagnostic, BodyRange, EditorBodySession } from "./editor-body.ts";
import type { SiteParts } from "./site-parts.ts";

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

/** 마크 단추를 눌렀을 때(`onAction`) 받는 것. */
export interface EditorMarkActionContext<TAttrs = Record<string, unknown>> {
	type: string;
	/** 고른 글자의 자리. */
	range: BodyRange;
	/** 고른 글자에 걸린 이 마크의 첫 속성. 없으면 `null`이다. */
	attrs: TAttrs | null;
	body: EditorBodySession;
	site: SiteParts;
}

/** 커서가 이 마크에 있을 때 뜨는 카드(`Card`)가 받는 props. 카드가 닫힌 뒤에 부른 쓰기는 무시되거나 `false`다. */
export interface EditorMarkCardProps<TAttrs = Record<string, unknown>> {
	type: string;
	/** 이 마크가 걸린 자리. */
	range: BodyRange;
	/** 저장된 속성 그대로다. 정의에 맞지 않는 값일 수 있다. */
	attrs: TAttrs;
	body: EditorBodySession;
	site: SiteParts;
	/** 마크를 빼고 카드를 닫는다. */
	remove: () => void;
	/** 카드를 닫고 본문으로 돌아간다. */
	close: () => void;
}

/** 고치는 본문에서 마크가 걸린 글자를 감싸는 컴포넌트(`DraftView`)가 받는 props. */
export interface EditorMarkDraftViewProps<TAttrs = Record<string, unknown>> {
	type: string;
	attrs: TAttrs;
	/** 지금 본문. 바뀔 때마다 새로 받는다. */
	doc: Doc;
	blockLinks?: Readonly<Record<string, string>>;
	/** 고치는 글자. 한 번만 그리고, 단추 같은 것으로 감싸지 않는다. */
	children: ReactNode;
}

/** 읽기 전용 본문(발행본 보기 · 원문 칸)에서 마크가 걸린 글자를 감싸는 컴포넌트(`ReadView`)가 받는 props. */
export interface EditorMarkReadViewProps<TAttrs = Record<string, unknown>> {
	type: string;
	attrs: TAttrs;
	/** 이 본문의 이름(`EditorBodySession.scope`). */
	scope: string;
	blockLinks?: Readonly<Record<string, string>>;
	children: ReactNode;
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
	/** 단추를 보일지. 오류를 던지면 보인다. */
	available?: (site: SiteParts) => boolean;
	/** 단추를 누르면 속성 창 대신 하는 일. 오류를 던지거나 거절된 Promise를 돌려줘도 편집기는 그대로다. */
	onAction?: (context: EditorMarkActionContext<TAttrs>) => void;
	/** 커서가 이 마크에 있을 때 기본 카드 대신 뜨는 카드. 그리지 못하면 기본 카드가 대신한다. */
	Card?: ComponentType<EditorMarkCardProps<TAttrs>>;
	/** 고치는 본문에서 블로그의 컴포넌트 대신 글자를 감싼다. 그리지 못하면 글자만 남는다. */
	DraftView?: ComponentType<EditorMarkDraftViewProps<TAttrs>>;
	/** 읽기 전용 본문에서 블로그의 컴포넌트 대신 글자를 감싼다. 그리지 못하면 블로그의 컴포넌트가 대신한다. */
	ReadView?: ComponentType<EditorMarkReadViewProps<TAttrs>>;
	/** 고치는 본문에서 이 마크로 확인할 것을 찾는다. 오류를 던지거나 배열이 아니면 없는 것으로, `id`나 `label`이 빈 항목은 뺀다. */
	diagnose?: (context: BodyDiagnoseContext) => readonly BodyDiagnostic[];
}

/** 속성 타입이 저마다 다른 마크의 구성을 한 맵에 담는 모양. */
type AnyMarkConfig = Omit<EditorMarkConfig, "Editor" | "onAction" | "Card" | "DraftView" | "ReadView"> & {
	Editor?: BivariantComponent<EditorMarkEditorProps>;
	onAction?: { bivariant(context: EditorMarkActionContext): void }["bivariant"];
	Card?: BivariantComponent<EditorMarkCardProps>;
	DraftView?: BivariantComponent<EditorMarkDraftViewProps>;
	ReadView?: BivariantComponent<EditorMarkReadViewProps>;
};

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

/** 마크 `type`에 적은 구성. 프로토타입에서 온 이름은 없는 것으로 본다. */
export const markConfig = (configs: EditorMarkConfigs = {}, type: string): AnyMarkConfig | undefined =>
	Object.hasOwn(configs, type) ? configs[type] : undefined;

/** 마크 `type`을 보일 아이콘과 이름, 전용 컴포넌트와 동작. */
export function markLook(configs: EditorMarkConfigs | undefined, type: string) {
	const { icon = Highlighter, label, Editor, Card, onAction } = markConfig(configs, type) ?? {};
	return { icon, label: label?.trim() || type, Editor, Card, onAction };
}

/** 마크 `type`을 걸 수 있는 곳. */
export const markScope = (configs: EditorMarkConfigs | undefined, type: string): MarkScope =>
	markConfig(configs, type)?.scope ?? "prose";

/** 이 사이트에서 마크 `type`의 단추를 보일지. */
export function isMarkAvailable(configs: EditorMarkConfigs | undefined, type: string, site: SiteParts): boolean {
	try {
		return markConfig(configs, type)?.available?.(site) !== false;
	} catch {
		return true;
	}
}
