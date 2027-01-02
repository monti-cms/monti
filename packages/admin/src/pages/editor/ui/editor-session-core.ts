import type { Collection, Entry } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import type { PublicationReview } from "../../../shared/api/publication-review.ts";
import type { SessionNotice, SessionState, TaskKind } from "../model/editor-session.ts";

/** 작업이 쓰는 세션 안쪽(`editor-session.ts`가 만든다). */
export interface SessionCore {
	client: AdminClient;
	collection: Collection;
	hasBody: boolean;
	state: () => SessionState;
	update: (change: (s: SessionState) => SessionState) => void;
	/** 같은 글의 서버 응답을 편집 상태와 함께 반영한다. */
	applyServerEntry: (entry: Entry) => void;
	/** 발행 결과를 반영한 뒤 앞선 글 읽기를 취소하고 관련 캐시를 동기화한다. */
	syncPublicationQueries: () => Promise<void>;
	notify: (notice: SessionNotice) => void;
	openSettings: () => void;
	invalidate: () => void;
	invalidateTrash: () => void;
	/** 지운 언어의 작업본을 조회 캐시에서 버린다. 다시 열었을 때 지운 글이 보이지 않게 한다. */
	forgetLocale: (id: string, locale: string) => void;
	/** 일 하나를 줄 끝에 세우고 결과와 실패를 그대로 돌려준다. */
	inLine: <T>(kind: TaskKind, run: () => Promise<T>) => Promise<T>;
	/** 일 하나를 줄 끝에 세운다. 떠난 뒤 끝난 일의 결과와 실패는 부른 화면에 돌려주지 않는다(`null`). */
	enqueue: <T>(kind: TaskKind, run: () => Promise<T>) => Promise<T | null>;
	/** 충돌이나 버린 변경 없이 작업 앞의 저장을 진행할 수 있는가. */
	canEnsureSaved: () => boolean;
	/** 작업 앞의 저장. `null`이면 작업을 거기서 끝낸다(충돌 창이 열려 있거나, 저장이 거절 · 실패했다). */
	ensureSaved: () => Promise<Entry | null>;
	/** 검토한 작업본과 발행본을 기억한다. */
	reviewPublication: () => PublicationReview;
	/** 검토 이후 연속된 자기 저장의 마지막 작업본 버전만 반영한다. */
	advanceReviewedDraft: (review: PublicationReview) => PublicationReview | null;
	/** 단건 공개·취소 요청이 시작된 때의 선택 해제 동작을 잡는다. */
	capturePublicationDeselect: (id: string) => (() => void) | undefined;
	sendSave: (expected?: string) => Promise<Entry | null>;
	clearTimer: () => void;
	/** 보낼 것이 있으면 자동 저장을 다시 건다. 이미 보낸 초안이면 걸지 않는다. */
	schedule: () => void;
	discard: () => void;
}

/** 발행하기 전에 화면이 확인할 것. 거짓이면 발행하지 않는다. */
export interface PublishCheck {
	/** 빠진 칸이 없을 때 발행 전 진단을 위해 기다릴 비동기 준비(예: 번역 상태 조회). */
	prepare?: () => Promise<void>;
	/** 빠진 칸이 없는 상태에서 발행 전과 저장하기 직전에 확인한다. */
	atTurn: () => boolean;
}
