import { Button, Field, Input, MontiMotion, SecretInput } from "@monti-cms/shared-ui";
import type { FormEvent } from "react";
import { useMessages } from "../../i18n/i18n.tsx";

/** 로그인 화면이 보이는 상태. 상태는 데모 데이터나 스토리가 정한다. */
export interface SignInViewProps {
	siteName: string;
	/** 보낸 뒤의 실패: 이메일 · 비밀번호가 틀림, 그 밖의 실패. */
	error?: "credentials" | "other";
	/** 여러 번 틀려 잠시 막힘. */
	locked?: boolean;
	/** 보내는 중. */
	pending?: boolean;
	onSubmit?: (credentials: { email: string; password: string }) => void;
}

/**
 * 로그인: 바탕 위에 뜬 카드 하나. 위에 움직이는 Monti(보내는 중에는 생각하고, 실패하면 막힌 얼굴)와 사이트 이름,
 * 그 아래 이메일 · 비밀번호 칸과 넓은 로그인 버튼. 실패 문구 줄은 자리를 지켜 문구가 와도 아무것도 움직이지 않는다.
 */
export function SignInView({ siteName, error, locked = false, pending = false, onSubmit }: SignInViewProps) {
	const t = useMessages().signIn;
	const message = locked ? t.locked : error === "credentials" ? t.credentials : error === "other" ? t.other : "";
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const data = new FormData(event.currentTarget);
		onSubmit?.({ email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") });
	};
	return (
		<main className="flex min-h-screen items-center justify-center bg-surface-0 px-4 py-12 font-sans text-ink">
			<div data-monti-level="1" className="w-full max-w-96 rounded-2xl border border-border bg-surface-1 p-8 shadow-1">
				<div className="flex flex-col items-center gap-4 pb-8">
					<MontiMotion variant="logo" state={pending ? "thinking" : error || locked ? "blocked" : "intro"} size="lg" />
					<h1 className="m-0 text-center text-type-heading">{siteName}</h1>
				</div>
				<form onSubmit={submit} className="grid gap-4">
					<Field label={t.email}>
						<Input name="email" type="email" autoComplete="username" size="lg" required />
					</Field>
					<Field label={t.password}>
						<SecretInput
							name="password"
							autoComplete="current-password"
							size="lg"
							aria-invalid={error === "credentials" || locked || undefined}
							required
						/>
					</Field>
					<div className="grid gap-2 pt-2">
						<Button type="submit" variant="primary" size="lg" loading={pending} disabled={locked}>
							{t.submit}
						</Button>
						<p role="alert" className="m-0 min-h-4.5 text-center text-error text-type-caption">
							{message}
						</p>
					</div>
				</form>
			</div>
		</main>
	);
}
