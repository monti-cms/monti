import { useState } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import { ApiKeysView, type CreatedKey } from "../screens/api-keys/view.tsx";
import { AiLauncher } from "./ai-dock.tsx";
import { useFixtures, useToast, useUpdateFixtures } from "./demo.tsx";

// API 키의 데모 컨테이너: 만들기는 데모 키 값을 지어 한 번 보이고 끝 네 자리만 남기며, 폐기는 그 줄을 뺀다.
// 서버가 오면 `keys.create` · `keys.delete` Operation이 맡는다(core `keys.create`는 키 값을 입력으로 받는다: 보고서 참고).

/** 데모 키 값(`mk_` + 32자리 16진수). */
function demoSecret(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	return `mk_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function KeysRoute() {
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const t = useMessages().keys;
	const [created, setCreated] = useState<CreatedKey | undefined>(undefined);
	const [toast, notify] = useToast();
	return (
		<ApiKeysView
			keys={fixtures.keys}
			onCreate={({ name, service }) => {
				const secret = demoSecret();
				const key = { id: crypto.randomUUID(), name, service, last4: secret.slice(-4), created_at: new Date() };
				update((prev) => ({ ...prev, keys: [key, ...prev.keys] }));
				setCreated({ name, secret });
			}}
			created={created}
			onCopySecret={(secret) => {
				navigator.clipboard?.writeText(secret).catch(() => {});
			}}
			onCreatedClose={() => setCreated(undefined)}
			onRevoke={(id) => {
				update((prev) => ({ ...prev, keys: prev.keys.filter((key) => key.id !== id) }));
				notify(t.revoked);
			}}
			toast={toast}
			headerEnd={<AiLauncher />}
		/>
	);
}
