import { type AdminPlugin, type AdminPluginApi, defineAdminPlugin } from "@monti-cms/admin";
import { generateId } from "ai";
import { MessageSquare, Sparkles } from "lucide-react";
import { createAiClient } from "../client/client.ts";
import type { AiClient, AiClientOptions } from "../client/types.ts";
import { pendingApprovals } from "./model/approvals.ts";
import { createChatStore } from "./store/chat-store.ts";
import { createSettingsSaver } from "./store/settings-saver.ts";
import { AgentPage } from "./ui/agent-page.tsx";
import { type AiInstance, AiProvider, useChatState } from "./ui/ai-context.tsx";
import { MontiPopup } from "./ui/monti-popup.tsx";
import { SettingsTab } from "./ui/settings-tab.tsx";

/** AI 서버로 가는 요청의 설정, 또는 직접 만든 클라이언트. */
type AiAdminPluginOptions = AiClientOptions | { client: AiClient };

/**
 * AI 화면 플러그인을 만든다: `에이전트` 페이지, `설정 > AI` 탭, 상태 줄 `Monti` 팝업. 한 인스턴스의 화면들은 대화 상태를 함께
 * 쓰고, 인스턴스끼리는 섞이지 않는다.
 */
export function createAiAdminPlugin(options: AiAdminPluginOptions = {}): AdminPlugin {
	const client = "client" in options ? options.client : createAiClient(options);
	const instance: AiInstance = {
		id: generateId(),
		client,
		store: createChatStore(client),
		settingsSaver: createSettingsSaver(client),
	};

	/** 열린 대화에서 내 답을 기다리는 승인 요청 수. */
	function useBadge(): number | undefined {
		return pendingApprovals(useChatState(instance.store).thread.messages).length || undefined;
	}

	return defineAdminPlugin({
		name: "ai",
		pages: [
			{
				id: "agent",
				label: "에이전트",
				icon: MessageSquare,
				useBadge,
				Component: ({ api }: { api: AdminPluginApi }) => (
					<AiProvider instance={instance} api={api}>
						<AgentPage />
					</AiProvider>
				),
			},
		],
		settingsTabs: [
			{
				id: "model",
				label: "AI",
				icon: Sparkles,
				Component: ({ api }: { api: AdminPluginApi }) => (
					<AiProvider instance={instance} api={api}>
						<SettingsTab />
					</AiProvider>
				),
			},
		],
		statusBar: [
			{
				id: "chat",
				label: "Monti",
				icon: MessageSquare,
				useBadge,
				frame: "none",
				Popup: ({ api, onClose }) => (
					<AiProvider instance={instance} api={api}>
						<MontiPopup onClose={onClose} />
					</AiProvider>
				),
			},
		],
	});
}

/** 기본 서버 주소(`/api/ai`)를 쓰는 플러그인. */
export default createAiAdminPlugin();
