import { Banner, ButtonLink, type ButtonLinkProps, ChatInput } from "@monti-cms/ui";
import { formatAiError } from "../model/error.ts";
import { useAi, useChatState } from "./ai-context.tsx";
import { LoadErrorBanner } from "./load-error.tsx";
import { chatGateOf, useAiSettings } from "./queries.ts";

/** AI 설정 화면으로 가는 링크. */
export function SettingsLink(look: Pick<ButtonLinkProps, "variant" | "size">) {
	const { api, m } = useAi();
	return (
		<ButtonLink {...look} href={api.href("/settings/ai/model")}>
			{m.setupLink}
		</ButtonLink>
	);
}

/** 대화 아래의 보내기 칸. 보내다 난 오류는 칸 바로 위에, 기본 모델이 없으면 칸 대신 설정 안내가 선다. */
export function Composer() {
	const { store, api, m } = useAi();
	const { draft, run, runError, thread, activeId, deletingId } = useChatState(store);
	const settings = useAiSettings();
	const gate = chatGateOf(settings);
	if (gate === "error") return <LoadErrorBanner title={m.settingsError} onRetry={() => void settings.refetch()} />;
	if (gate === "unset") {
		return (
			<Banner>
				<div className="flex items-center justify-between gap-2">
					<span className="min-w-0">{m.setupTitle}</span>
					<SettingsLink variant="quiet" size="xs" />
				</div>
			</Banner>
		);
	}
	const deleting = activeId !== null && activeId === deletingId;
	const blocked = gate === "loading" || deleting || thread.status !== "ready" || (run !== null && run !== "streaming");
	return (
		<div className="flex flex-col gap-2">
			{runError === null ? null : <Banner tone="error">{formatAiError(runError, api.language)}</Banner>}
			<ChatInput
				value={draft}
				onValueChange={store.setDraft}
				onSubmit={(text) => void store.send(text, api.invalidate)}
				submitDisabled={blocked}
				streaming={run === "streaming"}
				onStop={store.stop}
				placeholder={m.placeholder}
				label={m.message}
				submitLabel={m.send}
				stopLabel={m.stop}
			/>
		</div>
	);
}
