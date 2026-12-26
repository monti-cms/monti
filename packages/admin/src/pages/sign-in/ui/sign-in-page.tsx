import { AuthShell, Banner, Button, Field, Input, MontiSignInMascot, SecretInput } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import pkg from "../../../../package.json";
import { bumpSessionEpoch, clearProtectedQueries, sessionQueries } from "../../../entities/session/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useOptionalAppNotice } from "../../../shared/lib/app-notice.tsx";
import { type EmailFieldError, type PasswordFieldError, safeNextPath, validateSignIn } from "../model/sign-in-model.ts";
import { useSignInMonti } from "./use-sign-in-monti.ts";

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
	const appNotice = useOptionalAppNotice();
	useEffect(() => {
		appNotice?.dismiss();
	}, [appNotice]);
	const target = safeNextPath(next);

	const sessionQuery = useQuery(sessionQueries.current(client));

	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [emailError, setEmailError] = useState<EmailFieldError>();
	const [passwordError, setPasswordError] = useState<PasswordFieldError>();
	const [formError, setFormError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);

	const monti = useSignInMonti(submitting);
	const emailRef = useRef<HTMLInputElement>(null);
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
		if (submitting) return;
		if (sessionQuery.data?.admin) navigateOnce();
		else if (sessionQuery.data?.admin === null) clearProtectedQueries(queryClient);
	}, [navigateOnce, queryClient, sessionQuery.data?.admin, submitting]);

	useEffect(() => {
		if (submitting || !focusPasswordRef.current) return;
		focusPasswordRef.current = false;
		passwordRef.current?.focus();
		passwordRef.current?.select();
	}, [submitting]);

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (submittingRef.current) return;

		const checked = validateSignIn(email, password);
		if (!checked.ok) {
			setEmailError(checked.emailError);
			setPasswordError(checked.passwordError);
			setFormError(null);
			if (checked.emailError !== undefined) emailRef.current?.focus();
			else passwordRef.current?.focus();
			return;
		}

		submittingRef.current = true;
		setSubmitting(true);
		setEmailError(undefined);
		setPasswordError(undefined);
		setFormError(null);

		try {
			await client.session.create({ email: checked.email, password: checked.password });
			bumpSessionEpoch(queryClient);
			// 제출 전에 시작된 탭 복귀 재조회가 낡은 null을 덮어쓰지 않도록 취소한 뒤 최신 세션을 읽는다.
			await queryClient.cancelQueries({ queryKey: sessionQueries.all });
			const refreshed = await queryClient.fetchQuery({ ...sessionQueries.current(client), staleTime: 0 }).then(
				() => true,
				() => false,
			);
			await queryClient.invalidateQueries({
				predicate: (query) => query.state.status === "error" && query.queryKey[0] !== sessionQueries.all[0],
			});
			if (!mountedRef.current) return;
			if (!refreshed) {
				await queryClient.cancelQueries({ queryKey: sessionQueries.all });
				queryClient.removeQueries({ queryKey: sessionQueries.all });
			}
			navigateOnce();
		} catch (error) {
			if (!mountedRef.current) return;
			const isCredentials = error instanceof AdminClientError && error.code === "UNAUTHORIZED";
			setFormError(isCredentials ? t.signIn.credentials : t.signIn.other);
			monti.fail();
			if (isCredentials) focusPasswordRef.current = true;
			submittingRef.current = false;
			setSubmitting(false);
		}
	};

	const hidingForm = !sessionQuery.isFetched || (!submitting && sessionQuery.data?.admin != null);
	const emailErrorText =
		emailError === "required" ? t.signIn.required : emailError === "invalidEmail" ? t.signIn.invalidEmail : undefined;
	const passwordErrorText = passwordError === "required" ? t.signIn.required : undefined;

	return (
		<AuthShell
			perch={<MontiSignInMascot look={monti.look} outcome={monti.outcome} />}
			title="Monti"
			footer={`monti v${pkg.version}`}
			pending={hidingForm}
		>
			<form
				className="flex flex-col gap-4"
				noValidate
				onSubmit={handleSubmit}
				onBlur={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget)) monti.blurField();
				}}
			>
				{formError ? <Banner tone="error">{formError}</Banner> : null}
				<Field label={t.signIn.email} error={emailErrorText}>
					<Input
						ref={emailRef}
						name="email"
						type="email"
						autoComplete="username"
						autoCapitalize="none"
						spellCheck={false}
						disabled={submitting}
						value={email}
						onFocus={(event) => monti.trackEmail(event.currentTarget)}
						onBlur={(event) => {
							const nextTarget = event.relatedTarget;
							if (nextTarget instanceof HTMLButtonElement && nextTarget.type === "submit") return;
							monti.blurField();
						}}
						onSelect={(event) => monti.trackEmail(event.currentTarget)}
						onPointerDown={monti.recover}
						onChange={(event) => {
							monti.recover();
							setEmail(event.target.value);
							monti.trackEmail(event.currentTarget);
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
						onFocus={(event) => monti.trackPassword(event.currentTarget)}
						onBlur={(event) => {
							const nextTarget = event.relatedTarget;
							if (
								nextTarget instanceof Node &&
								event.currentTarget.closest("[data-slot='input-group']")?.contains(nextTarget)
							)
								return;
							if (nextTarget instanceof HTMLButtonElement && nextTarget.type === "submit") return;
							monti.blurField();
						}}
						onSelect={(event) => monti.trackPassword(event.currentTarget)}
						onPointerDown={monti.recover}
						onShownChange={(shown) => monti.setPasswordShown(shown, passwordRef.current)}
						onChange={(event) => {
							monti.recover();
							setPassword(event.target.value);
							monti.trackPassword(event.currentTarget);
							if (passwordError !== undefined) setPasswordError(undefined);
						}}
					/>
				</Field>
				<div className="flex flex-col pt-2">
					<Button variant="brand" type="submit" loading={submitting}>
						{t.signIn.submit}
					</Button>
				</div>
			</form>
		</AuthShell>
	);
}
