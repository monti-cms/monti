import { Button, Divider, Icon, PageSection } from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { Fragment, type ReactNode, type RefObject, useRef } from "react";
import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type KeyGroups, keyProvider, type PluginKeys } from "../model/key-groups.ts";
import { CodeName, type KeyActions, KeyRow } from "./key-row.tsx";

interface SharedProps {
	pending: boolean;
	actions: KeyActions;
}

interface KeyListProps extends SharedProps {
	items: readonly ApiKey[];
	/** 키들의 서비스를 등록한 플러그인의 서비스들. 쓰는 플러그인이 없는 키는 생략한다. */
	services?: readonly KeyServiceInfo[];
}

/** 저장된 키들의 목록. */
function KeyList({ items, services, pending, actions }: KeyListProps) {
	return (
		<ul className="m-0 flex list-none flex-col p-0">
			{items.map((item, index) => (
				<KeyRow
					key={item.id}
					item={item}
					provider={keyProvider(item, services ?? [])}
					orphan={services === undefined}
					first={index === 0}
					pending={pending}
					actions={actions}
				/>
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

interface PluginKeysBodyProps extends SharedProps {
	group: PluginKeys;
	/** 플러그인을 부르는 이름. */
	title: string;
	/** `opener`는 누른 버튼. 구역에 첫 키가 생기면 `키 등록` 대신 `+ 키 추가`를 가리킨다. */
	onCreate: (title: string, services: readonly KeyServiceInfo[], opener: RefObject<HTMLButtonElement | null>) => void;
}

/** 플러그인 구역의 오른쪽 열: 키가 있으면 키들과 그 아래 `+ 키 추가`, 없으면 안내와 `키 등록` 한 줄. */
function PluginKeysBody({ group: { services, keys }, title, onCreate, ...shared }: PluginKeysBodyProps) {
	const m = useMessages().keys;
	const opener = useRef<HTMLButtonElement>(null);
	const [first, ...others] = services;
	// 서비스가 하나뿐이면 플러그인보다 서비스 이름이 무슨 키인지 잘 알려 준다.
	const name = others.length === 0 ? first.label : title;
	if (keys.length === 0) {
		return (
			<div className="flex items-center justify-between gap-3">
				{others.length === 0 ? (
					<span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-1">
						<span className="wrap-anywhere min-w-0 font-semibold text-ink text-type-control">{first.label}</span>
						<span className="shrink-0 text-ink-soft text-type-caption">· {m.noKeys}</span>
					</span>
				) : (
					<span className="min-w-0 text-ink-soft text-type-control">{m.noPluginKeys}</span>
				)}
				<Button
					ref={opener}
					variant="secondary"
					size="sm"
					disabled={shared.pending}
					aria-label={m.registerFor(name)}
					onClick={() => onCreate(title, services, opener)}
				>
					{m.register}
				</Button>
			</div>
		);
	}
	return (
		<div className="flex flex-col">
			<KeyList items={keys} services={services} {...shared} />
			<Divider />
			<div className="flex pt-2">
				<Button
					ref={opener}
					variant="quiet"
					disabled={shared.pending}
					aria-label={m.addFor(name)}
					onClick={() => onCreate(title, services, opener)}
				>
					<Icon icon={Plus} size="sm" />
					{m.add}
				</Button>
			</div>
		</div>
	);
}

export interface KeySectionsProps extends SharedProps {
	groups: KeyGroups;
	/** 플러그인 이름을 구역 제목으로 바꾼다. */
	labelOf: (plugin: string) => string;
	onCreate: PluginKeysBodyProps["onCreate"];
}

/** 플러그인마다 한 구역씩, 맨 아래에 등록된 서비스가 없는 키. 설정 화면과 같은 두 열이고 구역 사이에 가는 선이 선다. */
export function KeySections({ groups, labelOf, onCreate, ...shared }: KeySectionsProps) {
	const m = useMessages().keys;
	return (
		<div className="flex w-full max-w-220 flex-col gap-8 pt-4">
			{groups.plugins.map((group, index) => {
				const { plugin } = group;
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
							<PluginKeysBody group={group} title={label} onCreate={onCreate} {...shared} />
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
						<KeyList items={groups.orphans} {...shared} />
					</PageSection>
				</>
			) : null}
		</div>
	);
}
