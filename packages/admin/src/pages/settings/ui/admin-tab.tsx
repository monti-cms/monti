import { Button, Divider, Icon, PageSection, SegmentedControl } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { sessionQueries, signOut } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { SettingsTabBody } from "./settings-tab-body.tsx";

export interface AdminTabProps {
	onNotify: (message: string) => void;
	/** 저장하지 않은 초안을 두고 로그아웃해도 되는지 묻는다. */
	confirmLeave: () => Promise<boolean>;
}

/** 이름이 왼쪽, 고치는 것이 오른쪽 끝에 선 한 줄. 구역의 첫 줄은 위 여백 없이 구역 제목과 나란하다. */
function SettingRow({ label, children }: { label: ReactNode; children: ReactNode }) {
	return (
		<div data-slot="settings-row" className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
			<span className="min-w-0 truncate font-medium text-ink text-type-control">{label}</span>
			{children}
		</div>
	);
}

/** 설정 > 관리자 탭. 브라우저 개인 설정(화면 모드 · 화면 언어)과 계정 로그아웃을 제공한다. */
export function AdminTab({ onNotify, confirmLeave }: AdminTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.signOut");

	const [screenMode, setScreenMode] = usePref("screenMode");
	const [language, setLanguage] = usePref("language");
	const sessionQuery = useQuery(sessionQueries.current(client));

	const handleSignOut = () => {
		void lock.run(async () => {
			if (!(await confirmLeave())) return;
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
			<PageSection layout="split" title={m.settings.admin.screen}>
				<div className="flex flex-col">
					<SettingRow label={m.theme.label}>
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
					</SettingRow>
					<Divider />
					<SettingRow label={m.settings.admin.language}>
						<SegmentedControl
							aria-label={m.settings.admin.language}
							value={language}
							onValueChange={(value) => setLanguage(value as typeof language)}
							options={[
								{ value: "ko", ariaLabel: m.settings.admin.languages.ko, label: m.settings.admin.languages.ko },
								{ value: "en", ariaLabel: m.settings.admin.languages.en, label: m.settings.admin.languages.en },
							]}
						/>
					</SettingRow>
				</div>
			</PageSection>
			<Divider />
			<PageSection layout="split" title={m.settings.admin.account}>
				<SettingRow
					label={
						<span data-slot="settings-account-email" className="font-mono">
							{email}
						</span>
					}
				>
					<Button disabled={lock.pending} onClick={handleSignOut}>
						<Icon icon={LogOut} size="sm" />
						{m.settings.admin.signOut}
					</Button>
				</SettingRow>
			</PageSection>
		</SettingsTabBody>
	);
}
