import type { PromoteWarning } from "../../types.ts";

// 초안으로 옮기지 못한 것을 알리는 말.

const TEXT = {
	ko: {
		dropped_body: "본문이 없는 컬렉션이라 본문을 뺐어요",
		dropped_reference: "휴지통에 있는 파일을 뺐어요",
		incompatible_body: "본문 형식이 맞지 않아 뺐어요",
	},
	en: {
		dropped_body: "Body left out: this collection has none",
		dropped_reference: "A file in the trash was left out",
		incompatible_body: "Body left out: unsupported format",
	},
} as const;

export function formatPromoteWarning({ kind }: Pick<PromoteWarning, "kind">, language: "ko" | "en"): string {
	return TEXT[language][kind];
}
