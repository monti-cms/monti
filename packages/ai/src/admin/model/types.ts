/** 관리자 표시 언어. */
export type Language = "ko" | "en";

/** 도구 하나를 부르는 말들: 이름, 승인을 묻는 말, 실행 중 · 끝남 · 실패를 알리는 말. */
export interface ToolWords {
	title: string;
	question: string;
	running: string;
	done: string;
	failed: string;
}
