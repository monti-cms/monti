import { DetailItem, DetailList, Field, Input, PageSection, Skeleton } from "@monti-cms/ui";
import type { FormEvent } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DevOnlyTitle } from "./read-only-badge.tsx";
import { SettingsLoadError } from "./settings-load-error.tsx";
import { SettingsTabBody } from "./settings-tab-body.tsx";
import type { SettingsWork } from "./use-settings-work.ts";

/** 설정 > 사이트 탭. 개발 서버(`config.dev === true`)에서만 사이트 이름을 고친다. */
export function SiteTab({ work: { config, isDev, isReadOnly, pending, siteName, save } }: { work: SettingsWork }) {
	const { site: m, tabs } = useMessages().settings;
	const title = <DevOnlyTitle isReadOnly={isReadOnly}>{tabs.site}</DevOnlyTitle>;

	if (config.data === undefined) {
		if (config.isError) return <SettingsLoadError onRetry={() => void config.refetch()} />;
		return (
			<SettingsTabBody>
				<PageSection layout="split" title={title}>
					<Field label={m.name} htmlLabel={false}>
						<Skeleton corner="control" height="control" motion="delayed" />
					</Field>
				</PageSection>
			</SettingsTabBody>
		);
	}

	if (!isDev) {
		return (
			<SettingsTabBody>
				<PageSection layout="split" title={title}>
					<DetailList>
						<DetailItem label={m.name}>
							<span data-slot="settings-site-name-readonly">{config.data.name}</span>
						</DetailItem>
					</DetailList>
				</PageSection>
			</SettingsTabBody>
		);
	}

	const submit = (event: FormEvent) => {
		event.preventDefault();
		save();
	};
	return (
		<SettingsTabBody>
			<PageSection layout="split" title={title}>
				<form className="flex flex-col gap-4" onSubmit={submit} noValidate>
					<Field label={m.name} error={siteName.isEmpty ? m.nameRequired : undefined}>
						<Input
							value={siteName.value}
							placeholder={m.namePlaceholder}
							disabled={pending}
							onChange={(event) => siteName.change(event.target.value)}
						/>
					</Field>
				</form>
			</PageSection>
		</SettingsTabBody>
	);
}
