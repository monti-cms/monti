import { Button, Divider, Icon, PageSection } from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type KeyGroups, type ServiceKeys, sharedLabelsOf } from "../model/key-groups.ts";
import { CodeName, type KeyActions, KeyRow } from "./key-row.tsx";

interface SharedProps {
	pending: boolean;
	actions: KeyActions;
}

/** 저장된 키들의 목록. */
function KeyList({ items, orphan, pending, actions }: SharedProps & { items: readonly ApiKey[]; orphan?: boolean }) {
	return (
		<ul className="m-0 flex list-none flex-col p-0">
			{items.map((item) => (
				<KeyRow key={item.id} item={item} orphan={orphan} pending={pending} actions={actions} />
			))}
		</ul>
	);
}

/** 구역의 왼쪽 열: 제목과 그 아래 흐린 글. */
function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
	return (
		<span className="flex min-w-0 flex-col gap-1">
			<span className="wrap-anywhere">{title}</span>
			{children}
		</span>
	);
}

/** 등록된 서비스 하나: 이름과 식별자, 키 등록 버튼, 그 아래 저장된 키. `name`은 화면 읽기 프로그램이 읽는 이름이다. */
function ServiceRow({
	service: { info, keys },
	name,
	pending,
	actions,
	onCreate,
}: SharedProps & { service: ServiceKeys; name: string; onCreate: (service: KeyServiceInfo) => void }) {
	const m = useMessages().keys;
	const isEmpty = keys.length === 0;
	return (
		<fieldset
			data-slot="key-service"
			aria-label={name}
			className="flex min-w-0 flex-col gap-1 py-2.5 first:pt-0 last:pb-0"
		>
			<div className="flex items-center justify-between gap-3">
				<span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2">
					<span className="min-w-0 truncate font-semibold text-ink text-type-control">{info.label}</span>
					<CodeName>{info.service}</CodeName>
					{isEmpty ? <span className="shrink-0 text-ink-soft text-type-caption">· {m.noKeys}</span> : null}
				</span>
				<Button
					variant="secondary"
					size="sm"
					disabled={pending}
					aria-label={isEmpty ? m.registerFor(name) : m.addFor(name)}
					onClick={() => onCreate(info)}
				>
					{isEmpty ? null : <Icon icon={Plus} size="sm" />}
					{isEmpty ? m.register : m.add}
				</Button>
			</div>
			{info.description ? (
				<p className="wrap-anywhere m-0 text-ink-soft text-type-caption">{info.description}</p>
			) : null}
			{isEmpty ? null : <KeyList items={keys} pending={pending} actions={actions} />}
		</fieldset>
	);
}

export interface KeySectionsProps extends SharedProps {
	groups: KeyGroups;
	/** 플러그인 이름을 구역 제목으로 바꾼다. */
	labelOf: (plugin: string) => string;
	onCreate: (service: KeyServiceInfo) => void;
}

/** 플러그인마다 한 구역씩, 맨 아래에 등록된 서비스가 없는 키. 설정 화면과 같은 두 열이고 구역 사이에 가는 선이 선다. */
export function KeySections({ groups, labelOf, onCreate, ...shared }: KeySectionsProps) {
	const m = useMessages().keys;
	const sharedLabels = sharedLabelsOf(groups);
	return (
		<div className="flex w-full max-w-220 flex-col gap-8 pt-4">
			{groups.plugins.map(({ plugin, services }, index) => {
				const label = labelOf(plugin);
				return (
					<Fragment key={plugin}>
						{index > 0 ? <Divider /> : null}
						<PageSection
							layout="split"
							title={
								<SectionTitle title={label}>{label === plugin ? null : <CodeName>{plugin}</CodeName>}</SectionTitle>
							}
						>
							<div className="flex flex-col">
								{services.map((service, at) => (
									<Fragment key={service.info.service}>
										{at > 0 ? <Divider /> : null}
										<ServiceRow
											service={service}
											name={
												sharedLabels.has(service.info.label)
													? m.serviceName(service.info.label, service.info.service)
													: service.info.label
											}
											onCreate={onCreate}
											{...shared}
										/>
									</Fragment>
								))}
							</div>
						</PageSection>
					</Fragment>
				);
			})}
			{groups.orphans.length > 0 ? (
				<>
					{groups.plugins.length > 0 ? <Divider /> : null}
					<PageSection
						layout="split"
						title={
							<SectionTitle title={m.orphans.title}>
								<span className="break-keep font-normal text-ink-soft text-type-caption">{m.orphans.description}</span>
							</SectionTitle>
						}
					>
						<KeyList items={groups.orphans} orphan {...shared} />
					</PageSection>
				</>
			) : null}
		</div>
	);
}
