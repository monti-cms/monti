/** 스토리의 극단 사례: 모든 패턴 스토리가 같은 값을 쓴다(배포하지 않는다). */

/** 200자 제목(띄어쓰기가 있는 긴 말). */
export const LONG_TITLE =
	"관리자 화면의 아주 긴 제목이 표와 머리와 패널에서 어떻게 보이는지 확인하려고 일부러 길게 쓴 글입니다 — 이 제목은 끝까지 읽히지 않아도 되지만 잘린 자리를 가리키면 툴팁이 온전한 제목을 말해야 하고, 라벨은 줄을 바꿔야 합니다 하나 둘 셋";

/** 띄어쓰기 없는 120자 주소. */
export const LONG_SLUG = `/posts/${"an-unbroken-slug-without-any-spaces-".repeat(4)}`.slice(0, 120);

/** 아주 긴 라벨(이름표: 줄을 바꾸고 자르지 않는다). */
export const LONG_LABEL = "이 열의 이름은 일부러 아주 길게 지은 라벨이라 줄을 바꿔야 합니다";

const STATUS = ["발행됨", "수정 중", "초안", "보관됨"] as const;
const WORDS = [
	"봄에 쓴 첫 글",
	"편집기를 다시 만든 이유",
	"읽은 책 정리",
	"사막의 밤하늘",
	"코드 블록 도구",
	"여름 여행 메모",
];

export interface StoryRow {
	id: string;
	status: (typeof STATUS)[number];
	title: string;
	slug: string;
	tags: string;
	date: string;
	size: string;
}

/** 표의 행 n개(같은 n이면 늘 같은 값). */
export function storyRows(count: number): StoryRow[] {
	return Array.from({ length: count }, (_, index) => ({
		id: `row-${index}`,
		status: STATUS[index % STATUS.length] ?? "초안",
		title: `${WORDS[index % WORDS.length]} ${index + 1}`,
		slug: `/posts/item-${index + 1}`,
		tags: index % 3 === 0 ? "여행, 사막, 밤하늘, 사진" : "메모",
		date: `10. ${String((index % 28) + 1).padStart(2, "0")}`,
		size: `${((index * 37) % 990) + 9}KB`,
	}));
}
