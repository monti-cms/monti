import { AuthShell, Banner, Button, Field, Input, MontiEyes, SecretInput } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { sessionQueries } from "../../../entities/session/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type EmailFieldError, type PasswordFieldError, safeNextPath, validateSignIn } from "../model/sign-in-model.ts";

interface SignInPageProps {
	/** 로그인 후 돌아갈 경로(`?next` 원본). `safeNextPath`로 정규화해 사용한다. */
	next?: string;
	/** 로그인 완료(또는 이미 로그인됨) 시 이동 콜백. */
	onSignedIn: (to: string, options: { replace: true }) => void;
}

/** 관리자 로그인 화면(`#/sign-in`). 미인증 상태에서 열리므로 `session.get`과 `session.create`만 호출한다. */
export function SignInPage({ next, onSignedIn }: SignInPageProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const t = useMessages();
	const target = safeNextPath(next);

	const sessionQuery = useQuery(sessionQueries.current(client));

	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [emailError, setEmailError] = useState<EmailFieldError>();
	const [passwordError, setPasswordError] = useState<PasswordFieldError>();
	const [formError, setFormError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);

	const passwordRef = useRef<HTMLInputElement>(null);
	const focusPasswordRef = useRef(false);
	const submittingRef = useRef(false);
	const redirectedRef = useRef(false);
	const mountedRef = useRef(true);
	const onSignedInRef = useRef(onSignedIn);
	onSignedInRef.current = onSignedIn;

	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	const navigateOnce = useCallback(() => {
		if (!mountedRef.current || redirectedRef.current) return;
		redirectedRef.current = true;
		onSignedInRef.current(target, { replace: true });
	}, [target]);

	useEffect(() => {
		if (submittingRef.current) return;
		if (sessionQuery.data?.admin) navigateOnce();
	}, [navigateOnce, sessionQuery.data?.admin]);

	useEffect(() => {
		if (submitting || !focusPasswordRef.current) return;
		focusPasswordRef.current = false;
		passwordRef.current?.focus();
	}, [submitting]);

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (submittingRef.current) return;

		const checked = validateSignIn(email, password);
		if (!checked.ok) {
			setEmailError(checked.emailError);
			setPasswordError(checked.passwordError);
			setFormError(null);
			return;
		}

		submittingRef.current = true;
		setSubmitting(true);
		setEmailError(undefined);
		setPasswordError(undefined);
		setFormError(null);

		try {
			await client.session.create({ email: checked.email, password: checked.password });
			try {
				await queryClient.fetchQuery({ ...sessionQueries.current(client), staleTime: 0 });
			} catch {
				queryClient.removeQueries({ queryKey: sessionQueries.all });
			}
			await queryClient.invalidateQueries({ predicate: (query) => query.state.status === "error" });
			navigateOnce();
		} catch (error) {
			if (!mountedRef.current) return;
			const isCredentials = error instanceof AdminClientError && error.code === "UNAUTHORIZED";
			setFormError(isCredentials ? t.signIn.credentials : t.signIn.other);
			if (isCredentials) focusPasswordRef.current = true;
		} finally {
			submittingRef.current = false;
			if (mountedRef.current) setSubmitting(false);
		}
	};

	const hidingForm = sessionQuery.isPending || sessionQuery.data?.admin != null;
	const emailErrorText =
		emailError === "required" ? t.signIn.required : emailError === "invalidEmail" ? t.signIn.invalidEmail : undefined;
	const passwordErrorText = passwordError === "required" ? t.signIn.required : undefined;

	return (
		<AuthShell mark={<MontiEyes size="md" />} title="Monti" pending={hidingForm}>
			<form className="flex flex-col gap-4" noValidate onSubmit={handleSubmit}>
				{formError ? <Banner tone="error">{formError}</Banner> : null}
				<Field label={t.signIn.email} error={emailErrorText}>
					<Input
						name="email"
						type="email"
						autoComplete="username"
						disabled={submitting}
						value={email}
						onChange={(event) => {
							setEmail(event.target.value);
							if (emailError !== undefined) setEmailError(undefined);
						}}
					/>
				</Field>
				<Field label={t.signIn.password} error={passwordErrorText}>
					<SecretInput
						ref={passwordRef}
						name="password"
						autoComplete="current-password"
						disabled={submitting}
						value={password}
						onChange={(event) => {
							setPassword(event.target.value);
							if (passwordError !== undefined) setPasswordError(undefined);
						}}
					/>
				</Field>
				<Button variant="primary" type="submit" loading={submitting}>
					{t.signIn.submit}
				</Button>
			</form>
		</AuthShell>
	);
}
