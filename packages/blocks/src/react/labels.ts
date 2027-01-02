import type { ChartDslErrorCode } from "../chart/types";

const defaults = {
	copy: "코드 복사",
	copied: "복사했어요",
	copyFailed: "복사하지 못했어요",
	collapsibleTitle: "펼치기",
	tab: "탭 {number}",
	fileTree: "파일",
	expandFileTree: "파일 트리 펼치기",
	collapseFileTree: "파일 트리 접기",
	codeNotes: "코드 주석",
	expandFold: "접은 글자 펼치기",
	collapseFold: "글자 접기",
	linkedCode: "연결된 코드",
	viewCode: "코드 전체 보기",
	closePreview: "닫기",
	returnToReading: "읽던 곳으로",
	barChart: "막대 차트",
	lineChart: "꺾은선 차트",
	areaChart: "영역 차트",
	pieChart: "원 차트",
	emptyChart: "표시할 데이터가 없어요",
	lineProblem: "{line}줄: {message}",
	mermaidFailed: "다이어그램을 그리지 못했어요",
	mermaidTooLong: "50,000자를 넘어 그리지 않았어요",
};

/** 사이트의 공개 블록 문구. 생략한 값은 기존 한국어 문구를 사용한다. */
export type BlockLabels = Partial<typeof defaults> & {
	chartErrors?: Partial<Record<ChartDslErrorCode, string>>;
};

export interface LabelProps {
	labels?: BlockLabels;
}

export function labelOf(labels: BlockLabels | undefined, key: keyof typeof defaults): string {
	return labels?.[key] ?? defaults[key];
}

/** 사이트가 정한 문구의 자리 표시자만 값으로 바꾼다. */
export function formatLabel(template: string, values: Record<string, string | number>): string {
	return template.replace(/\{(\w+)\}/g, (match, key: string) =>
		Object.hasOwn(values, key) ? String(values[key]) : match,
	);
}

export const lineProblem = (labels: BlockLabels | undefined, line: number, message: string) =>
	formatLabel(labelOf(labels, "lineProblem"), { line, message });
