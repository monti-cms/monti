import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type {
	AdminDiagnoseContext,
	AdminDiagnostic,
	AdminPluginApi,
	AdminPluginContext,
	PluginCallOptions,
	PluginInvalidateScope,
	PluginPageSpec,
	PluginResource,
	PluginSpec,
	StatusBarItemSpec,
} from "./model/types.ts";

// 사이트가 관리 화면에 꽂는 화면 확장 플러그인(`<MontiAdmin plugins={[...]} />`)의 공개 모양.

export type {
	AdminDiagnoseContext,
	AdminDiagnostic,
	AdminPluginApi,
	AdminPluginContext,
	PluginCallOptions,
	PluginInvalidateScope,
	PluginResource,
};

/** 상태 줄 팝업이 받는 것: 지금 화면의 맥락, 데이터 API, 닫기. 맥락이 바뀌어도 팝업은 새로 마운트되지 않는다. */
export interface AdminPluginPopupProps {
	context: AdminPluginContext;
	api: AdminPluginApi;
	onClose: () => void;
}

/** 사이드바 플러그인 페이지가 받는 것: 데이터 API. */
export interface AdminPluginPageProps {
	api: AdminPluginApi;
}

/** 상태 줄 오른쪽에 서는 단추 하나와 그것이 여는 우하단 팝업. */
export interface AdminStatusBarItem extends StatusBarItemSpec {
	icon?: LucideIcon;
	/** React 훅으로 배지 숫자를 계산한다. `0` 이하와 `undefined`는 숨긴다. */
	useBadge?: (api: AdminPluginApi, context: AdminPluginContext) => number | undefined;
	Popup: ComponentType<AdminPluginPopupProps>;
}

/** 사이드바에 서고 `#/p/<플러그인>/<페이지>`로 열리는 플러그인 페이지 하나. */
export interface AdminPluginPage extends PluginPageSpec {
	icon?: LucideIcon;
	/** React 훅으로 배지 숫자를 계산한다. `0` 이하와 `undefined`는 숨긴다. */
	useBadge?: (api: AdminPluginApi) => number | undefined;
	Component: ComponentType<AdminPluginPageProps>;
}

/** 도구 화면 탭 줄에 서고 `#/tools/<플러그인>/<탭>`으로 열리는 플러그인 도구 탭 하나. */
export interface AdminPluginToolsTab extends PluginPageSpec {
	icon?: LucideIcon;
	Component: ComponentType<AdminPluginPageProps>;
}

/** 설정 화면 탭 줄에 서고 `#/settings/<플러그인>/<탭>`으로 열리는 플러그인 설정 탭 하나. */
export interface AdminPluginSettingsTab extends PluginPageSpec {
	icon?: LucideIcon;
	Component: ComponentType<AdminPluginPageProps>;
}

/** 화면 확장 플러그인. `name`이 겹치면 먼저 등록한 것만 쓴다. */
export interface AdminPlugin
	extends PluginSpec<AdminStatusBarItem, AdminPluginPage, AdminPluginToolsTab, AdminPluginSettingsTab> {
	name: string;
	pages?: readonly AdminPluginPage[];
	toolsTabs?: readonly AdminPluginToolsTab[];
	settingsTabs?: readonly AdminPluginSettingsTab[];
	statusBar?: readonly AdminStatusBarItem[];
	diagnoseEntry?: (context: AdminDiagnoseContext) => readonly AdminDiagnostic[];
}

/** 플러그인을 적을 때 모양을 맞춰 보게 하는 도우미. 받은 것을 그대로 돌려준다. */
export function defineAdminPlugin(plugin: AdminPlugin): AdminPlugin {
	return plugin;
}
