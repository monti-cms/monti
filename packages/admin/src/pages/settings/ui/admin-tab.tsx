import { Button, Icon, PageSection, SegmentedControl } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { sessionQueries, signOut } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { SettingsTabBody } from "./settings-tab-body.tsx";

export interface AdminTabProps {
	onNotify: (message: string) => void;
}

/** 설정 > 관리자 탭. 브라우저 개인 설정(화면 모드 · 화면 언어)과 계정 로그아웃을 제공한다. */
export function AdminTab({ onNotify }: AdminTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.signOut");

	const [screenMode, setScreenMode] = usePref("screenMode");
	const [language, setLanguage] = usePref("language");
	const sessionQuery = useQuery(sessionQueries.current(client));

	const handleSignOut = () => {
		void lock.run(async () => {
			try {
				await signOut(client, queryClient);
			} catch (error) {
				onNotify(errorMessage(m, error));
			}
		});
	};

	const email = sessionQuery.data?.admin?.email;

	return (
		<SettingsTabBody>
			<PageSection title={m.settings.admin.screen}>
				<div className="flex flex-col gap-5">
					<div className="flex flex-col gap-1.5">
						<span className="font-semibold text-ink text-type-label">{m.theme.label}</span>
						<div>
							<SegmentedControl
								aria-label={m.theme.label}
								value={screenMode}
								onValueChange={(value) => setScreenMode(value as typeof screenMode)}
								options={[
									{
										value: "system",
										ariaLabel: m.theme.system,
										label: (
											<span className="inline-flex items-center gap-1.5">
												<Icon icon={Monitor} size="sm" />
												{m.theme.system}
											</span>
										),
									},
									{
										value: "light",
										ariaLabel: m.theme.light,
										label: (
											<span className="inline-flex items-center gap-1.5">
												<Icon icon={Sun} size="sm" />
												{m.theme.light}
											</span>
										),
									},
									{
										value: "dark",
										ariaLabel: m.theme.dark,
										label: (
											<span className="inline-flex items-center gap-1.5">
												<Icon icon={Moon} size="sm" />
												{m.theme.dark}
											</span>
										),
									},
								]}
							/>
						</div>
					</div>

					<div className="flex flex-col gap-1.5">
						<span className="font-semibold text-ink text-type-label">{m.settings.admin.language}</span>
						<div>
							<SegmentedControl
								aria-label={m.settings.admin.language}
								value={language}
								onValueChange={(value) => setLanguage(value as typeof language)}
								options={[
									{ value: "ko", ariaLabel: m.settings.admin.languages.ko, label: m.settings.admin.languages.ko },
									{ value: "en", ariaLabel: m.settings.admin.languages.en, label: m.settings.admin.languages.en },
								]}
							/>
						</div>
					</div>
				</div>
			</PageSection>

			<PageSection title={m.settings.admin.account}>
				<div className="flex flex-col gap-3">
					{email ? (
						<span data-slot="settings-account-email" className="font-mono text-ink text-type-control">
							{email}
						</span>
					) : null}
					<div>
						<Button disabled={lock.pending} onClick={handleSignOut}>
							<Icon icon={LogOut} size="sm" />
							{m.settings.admin.signOut}
						</Button>
					</div>
				</div>
			</PageSection>
		</SettingsTabBody>
	);
}
