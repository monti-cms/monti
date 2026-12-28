import type { Schema } from "@monti-cms/core";

// 사이트의 구조: 언어(첫 번째가 원문)와 컬렉션. 개발 서버에서는 관리자의 설정이 이 파일을 고쳐 쓰므로 값만 둔다.
export default {
	locales: ["ko", "en", "ja"],
	collections: {
		post: {
			label: "글",
			body: true,
			fields: {
				title: { type: "text", label: "제목", required: true },
				summary: { type: "text", label: "요약", max: 120 },
				cover: { type: "media", label: "표지" },
				category: { type: "relation", label: "카테고리", to: "category" },
			},
		},
		memo: {
			label: "메모",
			body: true,
			fields: { title: { type: "text", label: "제목", required: true } },
		},
		category: {
			label: "카테고리",
			fields: { title: { type: "text", label: "이름", required: true } },
		},
	},
} satisfies Schema;
