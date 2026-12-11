import { Box, Button, Field, Heading, Input, SecretInput, Stack, Text } from "@monti-cms/shared-ui";
import type { FormEvent } from "react";
import { useMessages } from "../../i18n/i18n.tsx";

/** 로그인 화면이 보이는 상태(reference/login.tsx). 상태는 데모 데이터나 스토리가 정한다. */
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

/** 로그인: 사이트 이름 아래 잉크 선, 좁은 폼 하나, 바닥의 판. 오류 줄은 자리를 지켜 오류가 와도 아무것도 움직이지 않는다. */
export function SignInView({ siteName, error, locked = false, pending = false, onSubmit }: SignInViewProps) {
	const t = useMessages().signIn;
	const passwordError = locked ? t.locked : error === "credentials" ? t.credentials : null;
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const data = new FormData(event.currentTarget);
		onSubmit?.({ email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") });
	};
	return (
		<Stack gap={32} minHeight="screen" paddingTop={48} paddingBottom={24} paddingX={16} background="page">
			<Stack grow align="center" justify="center">
				<Box width="side-panel">
					<Stack gap={32}>
						<Stack gap={20}>
							<Heading as="h1" variant="page">
								{siteName}
							</Heading>
							<Box border="bottom-contrast" />
						</Stack>
						<form onSubmit={submit}>
							<Stack gap={12}>
								<Stack gap={16}>
									<Field label={t.email} error={null}>
										<Input name="email" type="email" autoComplete="username" required />
									</Field>
									<Field label={t.password} error={passwordError}>
										<SecretInput
											name="password"
											kind="password"
											autoComplete="current-password"
											showLabel={t.show}
											hideLabel={t.hide}
											required
										/>
									</Field>
								</Stack>
								<Button type="submit" variant="primary" width="full" loading={pending} disabled={locked}>
									{t.submit}
								</Button>
								<Text as="p" variant="caption" tone="danger" role="alert">
									{error === "other" ? t.other : " "}
								</Text>
							</Stack>
						</form>
					</Stack>
				</Box>
			</Stack>
			<Text as="p" variant="micro" tone="faint" align="center">
				Monti
			</Text>
		</Stack>
	);
}
