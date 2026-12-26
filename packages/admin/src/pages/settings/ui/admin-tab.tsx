import { Button, Divider, Icon, PageSection, SegmentedControl, Switch } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { Fragment, useMemo } from "react";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { sessionQueries, signOut } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { listAdminStatusBarTools, moveStatusBarTool, toggleStatusBarTool } from "../model/settings-model.ts";

export interface AdminTabProps {
	onNotify: (message: string) => void;
}

/** 설정 > 관리자 탭. 브라우저 개인 설정(화면 모드 · 화면 언어 · 상태 줄 도구)과 계정 로그아웃을 제공한다. */
export function AdminTab({ onNotify }: AdminTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const plugins = usePlugins();
	const lock = useScopedWriteLock(queryClient, "settings.signOut");

	const [screenMode, setScreenMode] = usePref("screenMode");
	const [language, setLanguage] = usePref("language");
	const [statusBarPrefs, setStatusBarPrefs] = usePref("statusBarTools");
	const sessionQuery = useQuery(sessionQueries.current(client));

	const tools = useMemo(() => listAdminStatusBarTools(plugins, statusBarPrefs), [plugins, statusBarPrefs]);
	const toolKeys = useMemo(() => tools.map((item) => item.key), [tools]);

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
		<>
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

			{tools.length > 0 ? (
				<PageSection title={m.settings.admin.statusBarTitle}>
					<p className="m-0 text-ink-soft text-type-caption">{m.settings.admin.statusBarDescription}</p>
					<div className="flex flex-col">
						{tools.map((tool, index) => (
							<Fragment key={tool.key}>
								{index > 0 ? <Divider /> : null}
								<div
									data-slot="settings-status-bar-tool"
									data-tool-key={tool.key}
									className="flex min-h-11 items-center justify-between gap-3 py-2"
								>
									<span className="min-w-0 truncate font-medium text-ink text-type-body">{tool.label}</span>
									<div className="flex shrink-0 items-center gap-1.5">
										<Button
											variant="quiet"
											size="xs"
											iconOnly
											disabled={index === 0}
											aria-label={m.settings.admin.moveUp(tool.label)}
											onClick={() => setStatusBarPrefs(moveStatusBarTool(toolKeys, statusBarPrefs, tool.key, -1))}
										>
											<Icon icon={ArrowUp} size="sm" />
										</Button>
										<Button
											variant="quiet"
											size="xs"
											iconOnly
											disabled={index === tools.length - 1}
											aria-label={m.settings.admin.moveDown(tool.label)}
											onClick={() => setStatusBarPrefs(moveStatusBarTool(toolKeys, statusBarPrefs, tool.key, 1))}
										>
											<Icon icon={ArrowDown} size="sm" />
										</Button>
										<Switch
											aria-label={m.settings.admin.toggleTool(tool.label)}
											checked={tool.visible}
											onCheckedChange={(checked) =>
												setStatusBarPrefs(toggleStatusBarTool(statusBarPrefs, tool.key, checked))
											}
										/>
									</div>
								</div>
							</Fragment>
						))}
					</div>
					<div>
						<Button
							variant="quiet"
							size="sm"
							disabled={statusBarPrefs.order.length === 0 && statusBarPrefs.hidden.length === 0}
							onClick={() => setStatusBarPrefs({ order: [], hidden: [] })}
						>
							{m.settings.admin.resetTools}
						</Button>
					</div>
				</PageSection>
			) : null}

			<PageSection title={m.settings.admin.account}>
				<div className="flex flex-col gap-3">
					{email ? (
						<div className="flex flex-col gap-1">
							<span className="text-ink-soft text-type-caption">{m.settings.admin.signedInAs}</span>
							<span data-slot="settings-account-email" className="font-mono text-ink text-type-body">
								{email}
							</span>
						</div>
					) : null}
					<div>
						<Button disabled={lock.pending} onClick={handleSignOut}>
							<Icon icon={LogOut} size="sm" />
							{m.settings.admin.signOut}
						</Button>
					</div>
				</div>
			</PageSection>
		</>
	);
}
