import { Button, Field, Input, MontiMotion, SecretInput } from "@monti-cms/ui";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { useFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";

// 로그인: 틀 밖, 가운데 카드 하나. 오류 줄이 자리를 먼저 잡아 오류가 떠도 버튼이 밀리지 않고, 1분 뒤 잠금이 풀린다.

const LOCK_MS = 60_000;

export function SignInScreen() {
	const m = useMessages();
	const fixtures = useFixtures();
	const navigate = useNavigate();
	const [email, setEmail] = useState(fixtures.admin.email);
	const [password, setPassword] = useState("");
	const [attempts, setAttempts] = useState(0);
	const [error, setError] = useState<"credentials" | "locked" | null>(null);

	useEffect(() => {
		if (error !== "locked") return;
		const timer = setTimeout(() => {
			setAttempts(0);
			setError(null);
		}, LOCK_MS);
		return () => clearTimeout(timer);
	}, [error]);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (attempts >= 3) {
			setError("locked");
			return;
		}
		if (email.trim() === "" || password.trim() === "" || password === "wrong") {
			const next = attempts + 1;
			setAttempts(next);
			setError(next >= 3 ? "locked" : "credentials");
			return;
		}
		setError(null);
		navigate({ to: "/" });
	};
	return (
		<div className="flex h-full items-center justify-center bg-surface-1 p-6">
			<form
				onSubmit={submit}
				className="flex w-full max-w-96 flex-col gap-5 rounded-2xl border border-border bg-surface-0 p-8 shadow-2"
			>
				<div className="flex flex-col items-center gap-3">
					<MontiMotion variant="logo" state="idle" size="lg" />
					<h1 className="m-0 text-type-title">{fixtures.siteName}</h1>
				</div>
				<div className="flex flex-col gap-4">
					<Field label={m.signIn.email}>
						<Input
							size="lg"
							type="email"
							name="email"
							autoComplete="username"
							spellCheck={false}
							required
							value={email}
							onChange={(event) => {
								setEmail(event.target.value);
								if (error === "credentials") setError(null);
							}}
						/>
					</Field>
					<Field label={m.signIn.password}>
						<SecretInput
							size="lg"
							autoComplete="current-password"
							required
							value={password}
							onChange={(event) => {
								setPassword(event.target.value);
								if (error === "credentials") setError(null);
							}}
						/>
					</Field>
				</div>
				<div className="flex flex-col gap-2">
					<p role="alert" aria-live="polite" className="m-0 min-h-4 text-danger text-type-caption">
						{error === "locked" ? m.signIn.locked : error === "credentials" ? m.signIn.credentials : ""}
					</p>
					<Button variant="primary" size="lg" type="submit" disabled={error === "locked"}>
						{m.signIn.submit}
					</Button>
				</div>
			</form>
		</div>
	);
}
