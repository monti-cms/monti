/** 슬래시 메뉴 묶음. 메뉴에 이 순서로 선다. */
export const SLASH_GROUPS = ["basic", "media", "advanced", "custom", "plugin"] as const;

export type SlashGroup = (typeof SLASH_GROUPS)[number];

/** 검색에 쓰는 슬래시 항목의 모습. */
export interface SlashEntry {
	group: SlashGroup;
	label: string;
	/** 이름 말고도 찾을 수 있는 낱말들(띄어 쓴다). */
	keywords: string;
	/** 같은 일을 하는 마크다운 글자. */
	hint?: string;
}

const squash = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** 친 글에 맞는 항목만 원래 순서대로 남긴다. 이름은 띄어쓰기 없이 쳐도 찾고, 낱말과 마크다운 글자는 앞에서부터 맞춘다. */
export function filterSlashItems<Item extends SlashEntry>(items: readonly Item[], query: string): Item[] {
	const typed = squash(query);
	return items.filter(({ label, keywords, hint }) => {
		if (squash(label).includes(typed) || hint?.startsWith(typed)) return true;
		return keywords.split(" ").some((word) => word.toLowerCase().startsWith(typed));
	});
}
