import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type {
	AdminDiagnoseContext,
	AdminDiagnostic,
	AdminPluginContext,
	PluginSpec,
	StatusBarItemSpec,
} from "./model/types.ts";

// 사이트가 관리 화면에 꽂는 화면 확장 플러그인(`<MontiAdmin plugins={[...]} />`)의 공개 모양.

export type { AdminDiagnoseContext, AdminDiagnostic, AdminPluginContext };

/** 상태 줄 팝업이 받는 것: 지금 화면의 맥락과 닫기. 맥락이 바뀌어도 팝업은 새로 마운트되지 않는다. */
export interface AdminPluginPopupProps {
	context: AdminPluginContext;
	onClose: () => void;
}

/** 상태 줄 오른쪽에 서는 단추 하나와 그것이 여는 우하단 팝업. */
export interface AdminStatusBarItem extends StatusBarItemSpec {
	icon?: LucideIcon;
	Popup: ComponentType<AdminPluginPopupProps>;
}

/** 화면 확장 플러그인. `name`이 겹치면 먼저 등록한 것만 쓴다. */
export interface AdminPlugin extends PluginSpec<AdminStatusBarItem> {
	name: string;
	statusBar?: readonly AdminStatusBarItem[];
	diagnoseEntry?: (context: AdminDiagnoseContext) => readonly AdminDiagnostic[];
}

/** 플러그인을 적을 때 모양을 맞춰 보게 하는 도우미. 받은 것을 그대로 돌려준다. */
export function defineAdminPlugin(plugin: AdminPlugin): AdminPlugin {
	return plugin;
}
