import { Highlighter, type LucideIcon } from "lucide-react";

/** 서식 막대에서 맞춤 마크 하나가 보이는 모습. */
export interface EditorMarkConfig {
	/** 단추의 아이콘. 없으면 기본 마크 아이콘(`Highlighter`)이다. */
	icon?: LucideIcon;
	/** 말풍선, `더 보기` 항목, 속성 창 제목에 쓰는 이름. 없으면 마크의 `type`이다. */
	label?: string;
}

/** 마크 `type`마다의 아이콘과 이름. 없는 마크는 기본 아이콘과 `type`으로 보인다. */
export type EditorMarkConfigs = Readonly<Record<string, EditorMarkConfig | undefined>>;

/** `monti.config.ts`의 `marks` 정의에 있는 `type`만 받는 `EditorMarkConfigs`. */
export type EditorMarkConfigsFor<TMarks extends readonly { readonly type: string }[]> = {
	readonly [D in TMarks[number] as D["type"]]?: EditorMarkConfig;
};

/** 마크 `type`을 보일 아이콘과 이름. */
export function markLook(configs: EditorMarkConfigs = {}, type: string): Required<EditorMarkConfig> {
	const config = Object.hasOwn(configs, type) ? configs[type] : undefined;
	return { icon: config?.icon ?? Highlighter, label: config?.label?.trim() || type };
}
