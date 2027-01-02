import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Collection, Entry } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import type { CaptureOwnSave, CapturePublicationDeselect } from "../../../shared/api/publication-review.ts";
import type { EditorDraft } from "../model/editor-model.ts";
import type { SessionNotice, SessionState } from "../model/editor-session.ts";
import type { SessionTasks } from "./editor-session-tasks.ts";

/** 세션이 스스로 부르는 화면 쪽 처리기. `entryCreated`와 `ended` 말고는 붙어 있을 때만 부른다. */
export interface SessionHandlers {
	/** 새 글이 첫 저장으로 글이 되었다. */
	created: (entry: Entry) => void;
	/** 붙어 있을 때 시작한 자기 저장의 성공 응답을 받을 목록 검토본을 잡는다. 목록이 응답 시점의 선택을 확인한다. */
	captureOwnSave?: CaptureOwnSave;
	/** 붙어 있을 때 공개 요청을 보내면 그때의 목록 선택을 잡는다. */
	capturePublicationDeselect?: CapturePublicationDeselect;
	/** 새 글이 서버에 만들어졌다. 화면을 떠난 뒤에 답이 와도 부른다. */
	entryCreated?: (entry: Entry) => void;
	/** 화면을 떠났고 줄에 선 쓰기도 모두 끝났다. 이 뒤로는 `entryCreated`를 부르지 않는다. */
	ended?: () => void;
	/** 글 설정 패널을 열어 안내한다(주소 중복, 빠진 칸). */
	openSettings: () => void;
	/** 알림. 말을 만들 때 쓰도록 그때의 상태를 함께 준다. */
	notice: (notice: SessionNotice, state: SessionState) => void;
}

export interface EditorSessionInput {
	client: AdminClient;
	queryClient: QueryClient;
	collectionKey: string;
	collection: Collection;
	hasBody: boolean;
	entry: Entry;
	autosaveDelayMs: number;
	/** 렌더마다 새 콜백이 오므로 묶음을 받아 그때의 것을 부른다. */
	handlers: { current: SessionHandlers };
}

export interface EditorSession extends SessionTasks {
	getState: () => SessionState;
	subscribe: (listener: () => void) => () => void;
	/** 화면에 붙인다. 떼었다 다시 붙여도(StrictMode) 살아난다. */
	attach: () => void;
	/** 화면이 사라졌다. 자동 저장을 멈추고, 이미 누른 쓰기는 서버에서 끝까지 하되 화면에 돌려주지 않는다. */
	detach: () => void;
	/** 사용자가 `나가기`를 골랐다. 다시 고치기 전까지는 잃을 것이 없다. */
	discard: () => void;
	/** `나가기`를 골랐지만 떠나지 못했다(갈 곳을 만들지 못함). 버린 것을 되돌리고 자동 저장을 다시 건다. */
	keep: () => void;
	/** `나가기`로 버렸는가. 버린 글은 이미 줄에 서 있던 일도 저장하지 않는다. */
	isDiscarded: () => boolean;
	/** 지금 나가면 잃는 것이 있는가. 떠났거나 버린 세션이면 거짓. */
	losesWork: () => boolean;
	edit: (update: (draft: EditorDraft) => EditorDraft) => void;
	/** 무효화나 다른 탭에서 돌아왔을 때 다시 읽은 같은 글의 작업본. */
	receive: (entry: Entry, queryKey: QueryKey) => void;
	/** `저장` 단추. */
	save: () => Promise<Entry | null>;
	/** 발행본 보기에 들어가면 자동 저장을 멈추고, 초안으로 돌아오면 다시 건다. */
	pauseAutosave: () => void;
	resumeAutosave: () => void;
	uploadTracker: { started: (id: string) => void; ended: (id: string) => void };
}
