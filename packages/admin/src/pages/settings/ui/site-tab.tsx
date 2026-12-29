import { Field, Input, PageSection, Skeleton } from "@monti-cms/ui";
import { type FormEvent, useId } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { DevOnlyTitle } from "./read-only-badge.tsx";
import { SettingsLoadError } from "./settings-load-error.tsx";
import { SettingsTabBody } from "./settings-tab-body.tsx";
import type { SettingsWork } from "./use-settings-work.ts";

/** 설정 > 사이트 탭. 개발 서버(`config.dev === true`)에서만 사이트 이름을 고친다. 구역 제목이 곧 칸의 이름이라 오른쪽에는 이름을 다시 적지 않고, 읽는 동안에도 운영 서버에서도 같은 32px 줄에 선다. */
export function SiteTab({ work: { config, isDev, isReadOnly, pending, siteName, save } }: { work: SettingsWork }) {
	const m = useMessages().settings.site;
	const inputId = useId();
	const title = <DevOnlyTitle isReadOnly={isReadOnly}>{m.name}</DevOnlyTitle>;

	if (config.data === undefined) {
		if (config.isError) return <SettingsLoadError onRetry={() => void config.refetch()} />;
		return (
			<SettingsTabBody>
				<PageSection layout="split" title={title}>
					<div className="flex items-center text-type-menu">
						{/* 폭 없는 글자가 입력칸과 같은 글줄을 만들어, 다 읽었을 때 제목이 움직이지 않는다. */}
						{"\u200b"}
						<Skeleton corner="control" height="control" motion="delayed" />
					</div>
				</PageSection>
			</SettingsTabBody>
		);
	}

	if (!isDev) {
		return (
			<SettingsTabBody>
				<PageSection layout="split" title={title}>
					<p className="wrap-anywhere m-0 flex min-h-8 items-center text-ink text-type-control">{config.data.name}</p>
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
			<PageSection layout="split" title={<label htmlFor={inputId}>{m.name}</label>}>
				<form onSubmit={submit} noValidate>
					<Field error={siteName.isEmpty ? m.nameRequired : undefined}>
						<Input
							id={inputId}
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
