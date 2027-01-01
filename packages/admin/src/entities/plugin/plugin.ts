import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { Block } from "../../data/types.ts";
import type {
	AdminDiagnoseContext,
	AdminDiagnostic,
	AdminEditorSessionEndEvent,
	AdminEntryCreatedEvent,
	AdminPluginApi,
	AdminPluginContext,
	EditorSlashItemSpec,
	EditorViewSpec,
	MediaUseSpec,
	PluginCallOptions,
	PluginEntryWrite,
	PluginInsertOptions,
	PluginInvalidateScope,
	PluginPageSpec,
	PluginResource,
	PluginSpec,
	PluginUploadOptions,
	StatusBarItemSpec,
} from "./model/types.ts";

// 사이트가 관리 화면에 꽂는 화면 확장 플러그인(`<MontiAdmin plugins={[...]} />`)의 공개 모양.

export type {
	AdminDiagnoseContext,
	AdminDiagnostic,
	AdminEditorSessionEndEvent,
	AdminEntryCreatedEvent,
	AdminPluginApi,
	AdminPluginContext,
	PluginCallOptions,
	PluginEntryWrite,
	PluginInsertOptions,
	PluginInvalidateScope,
	PluginResource,
	PluginUploadOptions,
};

/** 상태 줄 팝업이 받는 것: 지금 화면의 맥락, 데이터 API, 닫기. 맥락이 바뀌어도 팝업은 새로 마운트되지 않는다. */
export interface AdminPluginPopupProps {
	context: AdminPluginContext;
	api: AdminPluginApi;
	onClose: () => void;
}

/** 플러그인 페이지와 도구 · 설정 탭이 받는 것: 데이터 API와 지금 주소의 쿼리. */
export interface AdminPluginPageProps {
	api: AdminPluginApi;
	/**
	 * 사이드바 페이지 주소의 쿼리 문자열(`"?item=a"`). 쿼리가 없으면 빈 문자열이다. 도구 · 설정 탭에는 주지 않는다.
	 * 라우터의 검색 직렬화를 거치므로 UUID나 일반 문자열 키를 권장하며, 순수 숫자·지수 표기 값은 정규화될 수 있다.
	 */
	search?: string;
}

/** 상태 줄 오른쪽에 서는 단추 하나와 그것이 여는 우하단 팝업. */
export interface AdminStatusBarItem extends StatusBarItemSpec {
	icon?: LucideIcon;
	/** React 훅으로 배지 숫자를 계산한다. `0` 이하와 `undefined`는 숨긴다. */
	useBadge?: (api: AdminPluginApi, context: AdminPluginContext) => number | undefined;
	/**
	 * 팝업의 창을 누가 그리는지. `panel`(기본)은 호스트가 이름과 닫기 단추가 있는 창에 `Popup`을 담는다. `none`은 `Popup`이
	 * 제 창을 통째로 그린다: 머리 줄 단추나 바닥 칸이 있는 창(`AiChatPanel`)에 쓰고, 닫기 단추는 `onClose`를 불러 직접 둔다.
	 */
	frame?: "panel" | "none";
	Popup: ComponentType<AdminPluginPopupProps>;
}

/** 사이드바에 서고 `/p/<플러그인>/<페이지>`로 열리는 플러그인 페이지 하나. */
export interface AdminPluginPage extends PluginPageSpec {
	icon?: LucideIcon;
	/** React 훅으로 배지 숫자를 계산한다. `0` 이하와 `undefined`는 숨긴다. */
	useBadge?: (api: AdminPluginApi) => number | undefined;
	Component: ComponentType<AdminPluginPageProps>;
}

/** 도구 화면 탭 줄에 서고 `/tools/<플러그인>/<탭>`으로 열리는 플러그인 도구 탭 하나. */
export interface AdminPluginToolsTab extends PluginPageSpec {
	icon?: LucideIcon;
	Component: ComponentType<AdminPluginPageProps>;
}

/** 설정 화면 탭 줄에 서고 `/settings/<플러그인>/<탭>`으로 열리는 플러그인 설정 탭 하나. */
export interface AdminPluginSettingsTab extends PluginPageSpec {
	icon?: LucideIcon;
	Component: ComponentType<AdminPluginPageProps>;
}

/** 편집기 전체 화면 모드가 받는 것: 편집 화면의 맥락, 데이터 API, 초안 편집으로 돌아가기. */
export interface AdminPluginEditorViewProps {
	context: AdminPluginContext;
	api: AdminPluginApi;
	onClose: () => void;
}

/**
 * 편집기를 통째로 쓰는 전체 화면 모드 하나. `발행 및 글 작업` 메뉴와 상태 줄 단추에서 열고, `placement: "topbar"`면 그 대신 초안
 * 편집기의 우상단 막대에서 연다. 열려 있는 동안 자동 저장을 멈추고, `api.replaceEntry`가 끝나거나 `onClose`를 부르면 초안 편집으로 돌아간다. 화면 틀(`EditorShell` · `EditorTopbar`)은 직접 세운다.
 */
export interface AdminPluginEditorView extends EditorViewSpec {
	icon?: LucideIcon;
	/** React 훅으로 상태 줄 단추의 배지 숫자를 계산한다. `0` 이하와 `undefined`는 숨긴다. 우상단 막대 단추에는 배지가 없다. */
	useBadge?: (api: AdminPluginApi, context: AdminPluginContext) => number | undefined;
	Component: ComponentType<AdminPluginEditorViewProps>;
}

/** 플러그인 출처 하나가 `쓰는 곳`에 보일 이름과, 누르면 갈 관리자 안의 자리(`"/p/inbox/list?item=a"`). */
export interface AdminPluginMediaUseResolved {
	label: string;
	/** 없거나 안전하지 않은 주소면 누를 수 없는 글자로 보인다. */
	to?: string;
}

/** 미디어 상세의 `쓰는 곳`에서 플러그인 출처(`source_kind`) 하나를 그리는 법. */
export interface AdminPluginMediaUse extends MediaUseSpec {
	/** 플러그인이 `media_uses`에 적는 `source_kind`. `"entry"` · `"template"`은 쓸 수 없고, 겹치면 먼저 등록한 것만 쓴다. */
	kind: string;
	icon?: LucideIcon;
	/** 항목을 찾지 못했을 때 보일 이름. */
	fallbackLabel: string | ((language: AdminPluginApi["language"]) => string);
	/** React 훅으로 출처 항목을 찾는다. 읽는 동안은 `undefined`, 없는 항목이면 `null`을 돌려준다. */
	useResolve: (sourceId: string, api: AdminPluginApi) => AdminPluginMediaUseResolved | null | undefined;
}

/** 편집기 `/` 슬래시 메뉴에서 플러그인 항목을 골랐을 때 띄우는 선택 창이 받는 것. */
export interface AdminEditorSlashPickerProps {
	api: AdminPluginApi;
	context: AdminPluginContext;
	/** 본문의 현재 커서 자리에 블록들을 넣는다. 넣으면 `true`. */
	insert: (blocks: readonly Block[]) => boolean;
	/** 선택 창을 닫고 본문 초점으로 돌아간다. */
	onClose: () => void;
}

/** 편집기 `/` 슬래시 메뉴에 플러그인이 더하는 항목 하나. */
export interface AdminEditorSlashItem extends EditorSlashItemSpec {
	icon?: LucideIcon;
	/** 항목을 고르면 커서 아래에 띄울 선택 창. */
	Picker: ComponentType<AdminEditorSlashPickerProps>;
}

/** 화면 확장 플러그인. `name`이 겹치면 먼저 등록한 것만 쓴다. */
export interface AdminPlugin
	extends PluginSpec<
		AdminStatusBarItem,
		AdminPluginPage,
		AdminPluginToolsTab,
		AdminPluginSettingsTab,
		AdminPluginEditorView,
		AdminPluginMediaUse,
		AdminEditorSlashItem
	> {
	name: string;
	pages?: readonly AdminPluginPage[];
	toolsTabs?: readonly AdminPluginToolsTab[];
	settingsTabs?: readonly AdminPluginSettingsTab[];
	statusBar?: readonly AdminStatusBarItem[];
	editorViews?: readonly AdminPluginEditorView[];
	mediaUses?: readonly AdminPluginMediaUse[];
	editorSlash?: readonly AdminEditorSlashItem[];
	diagnoseEntry?: (context: AdminDiagnoseContext) => readonly AdminDiagnostic[];
	onEntryCreated?: (api: AdminPluginApi, event: AdminEntryCreatedEvent) => void;
	onEditorSessionEnd?: (api: AdminPluginApi, event: AdminEditorSessionEndEvent) => void;
}

/** 플러그인을 적을 때 모양을 맞춰 보게 하는 도우미. 받은 것을 그대로 돌려준다. */
export function defineAdminPlugin(plugin: AdminPlugin): AdminPlugin {
	return plugin;
}
