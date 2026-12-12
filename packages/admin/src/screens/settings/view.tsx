import {
	Button,
	Chip,
	Field,
	Icon,
	Input,
	Select,
	Switch,
	Tab,
	TabList,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	TabPanel,
	Tabs,
	Textarea,
} from "@monti-cms/shared-ui";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Schema } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { Choice, ScreenPage } from "../page.tsx";

/** 설정의 탭(보이는 차례). */
export const SETTINGS_TABS = ["site", "languages", "collections", "admin"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** 사이트 탭의 값: 이름(core `config.name`)과 말투와 규칙 · 주소의 언어 표시. */
export interface SiteSettings {
	name: string;
	voice: string;
	/** 주소 앞에 언어를 붙이는 때: 번역 글에만, 또는 원문까지 늘. */
	localeInUrl: "translated" | "always";
}

/** 언어 하나: 코드와 그 언어의 이름. */
interface SettingsLocale {
	code: string;
	name: string;
}

/** 이 브라우저에만 두는 관리자 개인 설정. 바꾸면 곧바로 적용되고 `저장하고 적용`과 상관없다. */
export interface AdminPrefs {
	language: "ko" | "en";
	screenMode: "system" | "light" | "dark";
	pageSize: 25 | 50 | 100;
	showPet: boolean;
}

export interface SettingsViewProps {
	tab: SettingsTab;
	onTabChange: (tab: SettingsTab) => void;
	site: SiteSettings;
	/** AI가 고친 칸(글자가 AI 색이다). */
	siteAi?: { name?: boolean };
	onSiteChange: (site: SiteSettings) => void;
	/** 콘텐츠 언어: 첫 언어가 기본(원문) 언어다. */
	locales: readonly SettingsLocale[];
	/** 더할 수 있는 언어. */
	addable: readonly SettingsLocale[];
	onAddLocale: (code: string) => void;
	onRemoveLocale: (code: string) => void;
	collections: Schema["collections"];
	/** 아직 저장하지 않은 사이트 · 언어 변경의 수. 0이면 머리의 되돌리기 · 저장이 서지 않는다. */
	dirty: number;
	onRevert: () => void;
	onSave: () => void;
	prefs: AdminPrefs;
	onPrefsChange: (prefs: AdminPrefs) => void;
	/** 바닥에 잠깐 뜨는 완료 알림. */
	toast?: string;
	/** 머리 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

/**
 * 설정: 머리(제목 · 변경 수 · `모두 되돌리기` · `저장하고 적용` · Monti AI)와 네 탭.
 * 사이트 · 언어는 고친 것을 모아 한 번에 저장하고, 컬렉션은 스키마를 읽어 보이며, 관리자는 이 브라우저의 개인 설정을 곧바로 바꾼다.
 */
export function SettingsView(props: SettingsViewProps) {
	const messages = useMessages();
	const t = messages.settings;
	return (
		<ScreenPage
			title={messages.pages.settings}
			actions={
				props.dirty > 0 ? (
					<>
						<span className="text-label text-type-body tabular-nums">{t.dirty(props.dirty)}</span>
						<Button variant="quiet" size="lg" onClick={props.onRevert}>
							{t.revert}
						</Button>
						<Button variant="primary" size="lg" onClick={props.onSave}>
							{t.save}
						</Button>
					</>
				) : null
			}
			headerEnd={props.headerEnd}
			toast={props.toast}
		>
			<Tabs
				value={props.tab}
				onValueChange={(value) => {
					const found = SETTINGS_TABS.find((tab) => tab === value);
					if (found !== undefined) props.onTabChange(found);
				}}
			>
				<TabList>
					{SETTINGS_TABS.map((tab) => (
						<Tab key={tab} value={tab}>
							{t.tabs[tab]}
						</Tab>
					))}
				</TabList>
				<TabPanel value="site">
					<SitePanel {...props} />
				</TabPanel>
				<TabPanel value="languages">
					<LanguagesPanel {...props} />
				</TabPanel>
				<TabPanel value="collections">
					<CollectionsPanel collections={props.collections} />
				</TabPanel>
				<TabPanel value="admin">
					<AdminPanel prefs={props.prefs} onPrefsChange={props.onPrefsChange} />
				</TabPanel>
			</Tabs>
		</ScreenPage>
	);
}

function SitePanel({ site, siteAi, onSiteChange }: SettingsViewProps) {
	const t = useMessages().settings.site;
	return (
		<div className="flex max-w-160 flex-col gap-5 pb-6">
			<Field label={t.name}>
				<Input
					value={site.name}
					ai={siteAi?.name}
					onChange={(event) => onSiteChange({ ...site, name: event.target.value })}
				/>
			</Field>
			<Field label={t.voice}>
				<Textarea
					rows={4}
					value={site.voice}
					onChange={(event) => onSiteChange({ ...site, voice: event.target.value })}
				/>
			</Field>
			<Field label={t.localeInUrl}>
				<Select
					value={site.localeInUrl}
					onValueChange={(value) => {
						if (value === "translated" || value === "always") onSiteChange({ ...site, localeInUrl: value });
					}}
					options={[
						{ value: "translated", label: t.translated },
						{ value: "always", label: t.always },
					]}
				/>
			</Field>
		</div>
	);
}

/** 언어 한 줄: 이름과 코드, 끝 칸. */
function LocaleRow({ locale, end }: { locale: SettingsLocale; end?: ReactNode }) {
	return (
		<li className="flex min-h-11 items-center gap-3 border-divider border-b">
			<span className="min-w-0 flex-1 truncate">{locale.name}</span>
			<span className="font-mono text-label text-type-label">{locale.code}</span>
			{end}
		</li>
	);
}

function LanguagesPanel({ locales, addable, onAddLocale, onRemoveLocale }: SettingsViewProps) {
	const t = useMessages().settings.languages;
	const [source, ...translations] = locales;
	return (
		<div className="flex max-w-160 flex-col gap-6 pb-6">
			<section className="flex flex-col gap-2">
				<h2 className="m-0 text-type-heading">{t.source}</h2>
				{source === undefined ? null : (
					<ul className="m-0 list-none p-0">
						<LocaleRow locale={source} />
					</ul>
				)}
			</section>
			<section className="flex flex-col gap-2">
				<h2 className="m-0 text-type-heading">{t.translations}</h2>
				{translations.length === 0 ? (
					<p className="m-0 text-label text-type-body">{t.none}</p>
				) : (
					<ul className="m-0 list-none p-0">
						{translations.map((locale) => (
							<LocaleRow
								key={locale.code}
								locale={locale}
								end={
									<Button
										variant="quiet"
										size="sm"
										iconOnly
										aria-label={t.remove(locale.name)}
										onClick={() => onRemoveLocale(locale.code)}
									>
										<Icon icon={X} />
									</Button>
								}
							/>
						))}
					</ul>
				)}
				{addable.length > 0 ? (
					<div className="w-60 pt-2">
						<Select
							aria-label={t.add}
							placeholder={t.add}
							value={null}
							onValueChange={onAddLocale}
							options={addable.map((locale) => ({ value: locale.code, label: `${locale.name} (${locale.code})` }))}
						/>
					</div>
				) : null}
			</section>
		</div>
	);
}

function CollectionsPanel({ collections }: { collections: Schema["collections"] }) {
	const t = useMessages().settings.collections;
	return (
		<div className="flex flex-col gap-8 pb-6">
			{Object.entries(collections).map(([name, collection]) => (
				<section key={name} className="flex flex-col gap-2">
					<h2 className="m-0 flex items-center gap-3 text-type-heading">
						{collection.label ?? name}
						<span className="font-mono font-normal text-label text-type-label">{name}</span>
						{collection.body ? <Chip>{t.body}</Chip> : null}
					</h2>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>{t.key}</TableHead>
								<TableHead grow>{t.label}</TableHead>
								<TableHead>{t.type}</TableHead>
								<TableHead>{t.required}</TableHead>
								<TableHead>{t.relation}</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{Object.entries(collection.fields).map(([key, field]) => (
								<TableRow key={key}>
									<TableCell>
										<span className="font-mono text-type-label">{key}</span>
									</TableCell>
									<TableCell grow>{field.label ?? key}</TableCell>
									<TableCell>
										<span className="font-mono text-label text-type-label">{field.type}</span>
									</TableCell>
									<TableCell>
										{field.required ? (
											<span className="inline-flex">
												<Icon icon={Check} />
												<span className="sr-only">{t.required}</span>
											</span>
										) : null}
									</TableCell>
									<TableCell>
										<span className="font-mono text-label text-type-label">
											{field.type === "relation" ? `${field.to}${field.many ? "[]" : ""}` : ""}
										</span>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</section>
			))}
		</div>
	);
}

/** 개인 설정 한 줄: 왼쪽 이름, 오른쪽 그 값을 바꾸는 것. */
function PrefRow({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex min-h-14 items-center justify-between gap-6 border-divider border-b">
			<span className="text-type-body">{label}</span>
			{children}
		</div>
	);
}

const PAGE_SIZES = [25, 50, 100] as const;

function AdminPanel({ prefs, onPrefsChange }: Pick<SettingsViewProps, "prefs" | "onPrefsChange">) {
	const messages = useMessages();
	const t = messages.settings.admin;
	return (
		<div className="flex max-w-160 flex-col pb-6">
			<PrefRow label={t.language}>
				<Choice
					label={t.language}
					value={prefs.language}
					onValueChange={(language) => onPrefsChange({ ...prefs, language })}
					options={[
						{ value: "ko", label: "한국어" },
						{ value: "en", label: "English" },
					]}
				/>
			</PrefRow>
			<PrefRow label={t.screenMode}>
				<Choice
					label={t.screenMode}
					value={prefs.screenMode}
					onValueChange={(screenMode) => onPrefsChange({ ...prefs, screenMode })}
					options={(["system", "light", "dark"] as const).map((value) => ({ value, label: messages.theme[value] }))}
				/>
			</PrefRow>
			<PrefRow label={t.pageSize}>
				<Choice
					label={t.pageSize}
					value={String(prefs.pageSize)}
					onValueChange={(value) => {
						const pageSize = PAGE_SIZES.find((size) => String(size) === value);
						if (pageSize !== undefined) onPrefsChange({ ...prefs, pageSize });
					}}
					options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
				/>
			</PrefRow>
			<PrefRow label={t.pet}>
				<Switch
					aria-label={t.pet}
					checked={prefs.showPet}
					onCheckedChange={(showPet) => onPrefsChange({ ...prefs, showPet })}
				/>
			</PrefRow>
		</div>
	);
}
