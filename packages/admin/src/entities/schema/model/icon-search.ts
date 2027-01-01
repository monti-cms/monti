import { COLLECTION_ICONS, type CollectionIcon } from "@monti-cms/core/icons";
import { disassemble, getChoseong } from "es-hangul";
import { ICON_CATALOG } from "./icon-catalog.ts";

const squash = (text: string): string => text.replace(/[\s-]+/g, "").toLowerCase();

/** 낱말에 친 글이 들어 있는지. 자음만 치면 초성으로, 아니면 자모로 풀어 견줘 조합 중인 글자(`채` → `책`)도 찾는다. */
function matches(word: string, typed: string): boolean {
	if (/^[ㄱ-ㅎ]+$/.test(typed)) return getChoseong(word).includes(typed);
	return disassemble(word).includes(disassemble(typed));
}

/** 이름 · 낱말이 친 글과 맞는 아이콘을 원래 차례대로 남긴다. 화면 언어와 상관없이 한글과 영문을 모두 찾는다. */
export function searchCollectionIcons(query: string): CollectionIcon[] {
	const typed = squash(query);
	return COLLECTION_ICONS.filter((name) => {
		const { ko, en, keywords } = ICON_CATALOG[name];
		return [name, ko, en, ...keywords.split(" ")].some((word) => matches(squash(word), typed));
	});
}
