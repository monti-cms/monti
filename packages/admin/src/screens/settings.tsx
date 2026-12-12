import {
	Button,
	Chip,
	Dialog,
	Field,
	Icon,
	Input,
	Menu,
	MenuItem,
	MenuSeparator,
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
	Tabs,
	Textarea,
} from "@monti-cms/ui";
import { useNavigate, useParams } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Ellipsis, LogOut, Plus, Star, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { SETTINGS_TABS } from "../app/search.ts";
import { titleFieldKey, titleOf } from "../entities/entry/model/entry.ts";
import { useFixtures, useUpdateFixtures } from "../shared/api/provider.tsx";
import { localeName } from "../shared/i18n/format.ts";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { usePref } from "../shared/settings/prefs.ts";
import { useToast } from "../shared/ui/toast.ts";
import { AdminFrame, PageHeader, PageToast } from "./frame.tsx";
import { EditorToolsCustomizer } from "./settings-tools.tsx";

// 설정: 사이트 · 언어 · 컬렉션 · 관리자 탭. 사이트와 언어는 모아 두었다가 `저장하고 적용`으로 한꺼번에 쓰고,
// 관리자 탭(이 브라우저에만 두는 값)은 고르는 즉시 바뀐다. 컬렉션은 코드의 스키마라 읽기만 한다.

/** 저장하기 전까지 모아 두는 사이트 설정. */
interface SiteDraft {
	siteName: string;
	voice: string;
	localeInUrl: "never" | "translated" | "always";
	locales: readonly string[];
}

/** 언어 추가 메뉴에 서는 언어. */
const LANGUAGES = ["ko", "en", "ja", "zh", "de", "fr", "es"];

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="m-0 text-type-heading">{title}</h2>
			{children}
		</section>
	);
}

export function SettingsScreen() {
	const { tab } = useParams({ from: "/frame/settings/$tab" });
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const navigate = useNavigate();
	const [toast, notify] = useToast();
	const saved: SiteDraft = {
		siteName: fixtures.siteName,
		voice: fixtures.siteRules.voice,
		localeInUrl: fixtures.siteRules.localeInUrl,
		locales: fixtures.schema.locales,
	};
	const [draft, setDraft] = useState<SiteDraft>(saved);
	const [reviewOpen, setReviewOpen] = useState(false);
	const set = (next: Partial<SiteDraft>) => setDraft((prev) => ({ ...prev, ...next }));
	const changes = [
		draft.siteName !== saved.siteName,
		draft.voice !== saved.voice,
		draft.localeInUrl !== saved.localeInUrl,
		draft.locales.join() !== saved.locales.join(),
	].filter(Boolean).length;

	const removedLocales = saved.locales.filter((code) => !draft.locales.includes(code));
	const sourceChanged = draft.locales[0] !== saved.locales[0];
	const urlChanged = draft.localeInUrl !== saved.localeInUrl;
	const hasStructuralChanges = removedLocales.length > 0 || sourceChanged || urlChanged;

	useEffect(() => {
		if (changes === 0) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
		};
		window.addEventListener("beforeunload", onBeforeUnload);
		return () => window.removeEventListener("beforeunload", onBeforeUnload);
	}, [changes]);

	const commitApply = () => {
		const nextSource = draft.locales[0] ?? saved.locales[0] ?? "ko";
		const prevSource = saved.locales[0] ?? "ko";
		const allowed = new Set(draft.locales);
		update((prev) => {
			const nextTranslations = { ...prev.translations };
			const nextEntries = prev.entries.map((entry) => {
				const filteredLocales = Object.fromEntries(Object.entries(entry.locales).filter(([code]) => allowed.has(code)));
				if (!(nextSource in filteredLocales)) filteredLocales[nextSource] = "draft";

				let nextFields = entry.fields;
				let nextBody = entry.body;
				if (sourceChanged && entry.source_locale === prevSource) {
					const entryTranslations = { ...(nextTranslations[entry.id] ?? {}) };
					const promoted = entryTranslations[nextSource];
					if (promoted) {
						const titleKey = titleFieldKey(prev, entry.collection);
						const prevTitle = titleOf(entry);
						const prevBody = entry.body ?? { blocks: [] };
						nextFields = { ...entry.fields, [titleKey]: promoted.title };
						nextBody = promoted.body;
						delete entryTranslations[nextSource];
						if (allowed.has(prevSource)) {
							entryTranslations[prevSource] = {
								title: prevTitle,
								titleUntranslated: prevTitle.trim() === "",
								body: prevBody,
								blocks: Object.fromEntries(
									prevBody.blocks.map((block) => [block.id, { state: "translated" as const }]),
								),
							};
						}
					}
					for (const code of Object.keys(entryTranslations)) {
						if (!allowed.has(code)) delete entryTranslations[code];
					}
					nextTranslations[entry.id] = entryTranslations;
				}
				return {
					...entry,
					fields: nextFields,
					body: nextBody,
					locale: sourceChanged ? nextSource : entry.locale,
					source_locale: sourceChanged ? nextSource : entry.source_locale,
					locales: filteredLocales,
				};
			});
			return {
				...prev,
				siteName: draft.siteName,
				siteRules: { voice: draft.voice, localeInUrl: draft.localeInUrl },
				schema: { ...prev.schema, locales: [...draft.locales] },
				entries: nextEntries,
				translations: nextTranslations,
			};
		});
		setReviewOpen(false);
		notify(m.settings.saved);
	};

	const apply = () => {
		if (hasStructuralChanges) {
			setReviewOpen(true);
			return;
		}
		commitApply();
	};

	return (
		<AdminFrame>
			<PageHeader title={m.nav.settings}>
				{changes > 0 ? (
					<>
						<span className="text-muted text-type-body">{m.settings.dirty(changes)}</span>
						<Button variant="quiet" onClick={() => setDraft(saved)}>
							{m.settings.revert}
						</Button>
						<Button variant="primary" size="lg" onClick={apply}>
							{m.settings.save}
						</Button>
					</>
				) : null}
			</PageHeader>
			<div className="flex flex-col gap-4 pt-4 pb-16">
				<Tabs value={tab} onValueChange={(next: string) => navigate({ to: "/settings/$tab", params: { tab: next } })}>
					<TabList>
						{SETTINGS_TABS.map((key) => (
							<Tab key={key} value={key}>
								{m.settings.tabs[key]}
							</Tab>
						))}
					</TabList>
				</Tabs>
				<div className={`flex flex-col gap-8 pt-4 ${tab === "admin" ? "max-w-240" : "max-w-160"}`}>
					{tab === "site" ? <SiteTab draft={draft} set={set} /> : null}
					{tab === "languages" ? <LanguagesTab draft={draft} set={set} /> : null}
					{tab === "collections" ? <CollectionsTab /> : null}
					{tab === "admin" ? <AdminTab /> : null}
				</div>
			</div>
			<Dialog
				open={reviewOpen}
				onOpenChange={setReviewOpen}
				title={m.settings.review.title}
				actions={
					<>
						<Button variant="quiet" onClick={() => setReviewOpen(false)}>
							{m.cancel}
						</Button>
						<Button variant="primary" onClick={commitApply}>
							{m.settings.review.confirm}
						</Button>
					</>
				}
			>
				<div className="flex flex-col gap-3 text-type-body">
					<p className="m-0 text-label">{m.settings.review.description}</p>
					<ul className="m-0 flex flex-col gap-1.5 ps-5 text-ink">
						{removedLocales.map((code) => (
							<li key={code}>
								{localeName(code, code)} ({code}) ·{" "}
								{fixtures.entries.filter((entry) => entry.locales[code] !== undefined).length}
							</li>
						))}
						{sourceChanged && draft.locales[0] ? (
							<li>
								{m.settings.languages.source}: {localeName(saved.locales[0] ?? "ko", saved.locales[0] ?? "ko")} →{" "}
								{localeName(draft.locales[0], draft.locales[0])}
							</li>
						) : null}
						{urlChanged ? (
							<li>
								{m.settings.site.localeInUrl}: {m.settings.site[saved.localeInUrl]} →{" "}
								{m.settings.site[draft.localeInUrl]}
							</li>
						) : null}
					</ul>
				</div>
			</Dialog>
			<PageToast toast={toast} />
		</AdminFrame>
	);
}

function SiteTab({ draft, set }: { draft: SiteDraft; set: (next: Partial<SiteDraft>) => void }) {
	const m = useMessages();
	const s = m.settings.site;
	return (
		<>
			<Section title={s.nameTitle}>
				<Field label={s.name}>
					<Input size="lg" value={draft.siteName} onChange={(event) => set({ siteName: event.target.value })} />
				</Field>
			</Section>
			<Section title={s.voiceTitle}>
				<Field label={s.voice}>
					<Textarea rows={4} value={draft.voice} onChange={(event) => set({ voice: event.target.value })} />
				</Field>
			</Section>
			<Section title={s.urlTitle}>
				<Field label={s.localeInUrl}>
					<Select
						size="lg"
						aria-label={s.localeInUrl}
						value={draft.localeInUrl}
						onValueChange={(next) =>
							set({ localeInUrl: next === "always" ? "always" : next === "never" ? "never" : "translated" })
						}
						options={[
							{ value: "never", label: s.never },
							{ value: "translated", label: s.translated },
							{ value: "always", label: s.always },
						]}
					/>
				</Field>
			</Section>
		</>
	);
}

function LanguagesTab({ draft, set }: { draft: SiteDraft; set: (next: Partial<SiteDraft>) => void }) {
	const m = useMessages();
	const l = m.settings.languages;
	const fixtures = useFixtures();
	const total = fixtures.entries.length;
	const done = (code: string) => fixtures.entries.filter((entry) => entry.locales[code] !== undefined).length;
	const move = (from: number, to: number) => {
		const next = [...draft.locales];
		const [code] = next.splice(from, 1);
		if (code !== undefined) next.splice(to, 0, code);
		set({ locales: next });
	};
	const free = LANGUAGES.filter((code) => !draft.locales.includes(code));
	return (
		<Section title={l.title}>
			<Table>
				<TableBody>
					{draft.locales.map((code, index) => {
						const name = localeName(code, code);
						return (
							<TableRow key={code}>
								<TableCell grow>
									<span className="flex items-center gap-2">
										<span className="font-semibold">{name}</span>
										<span className="font-mono text-muted text-type-label">{code}</span>
										{index === 0 ? <Chip>{l.source}</Chip> : null}
									</span>
								</TableCell>
								<TableCell align="end">
									{index === 0 ? null : <span className="text-muted tabular-nums">{l.done(done(code), total)}</span>}
								</TableCell>
								<TableCell compact>
									{index === 0 ? null : (
										<Menu
											align="end"
											trigger={
												<Button variant="quiet" size="sm" iconOnly aria-label={l.more(name)}>
													<Icon icon={Ellipsis} />
												</Button>
											}
										>
											<MenuItem disabled={index <= 1} onClick={() => move(index, index - 1)}>
												<Icon icon={ArrowUp} />
												{l.up}
											</MenuItem>
											<MenuItem disabled={index === draft.locales.length - 1} onClick={() => move(index, index + 1)}>
												<Icon icon={ArrowDown} />
												{l.down}
											</MenuItem>
											<MenuItem onClick={() => move(index, 0)}>
												<Icon icon={Star} />
												{l.makeSource}
											</MenuItem>
											<MenuSeparator />
											<MenuItem
												danger
												onClick={() => set({ locales: draft.locales.filter((other) => other !== code) })}
											>
												<Icon icon={X} />
												{l.remove(name)}
											</MenuItem>
										</Menu>
									)}
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
			{free.length > 0 ? (
				<div>
					<Menu
						trigger={
							<Button variant="quiet">
								<Icon icon={Plus} />
								{l.add}
							</Button>
						}
					>
						{free.map((code) => (
							<MenuItem key={code} onClick={() => set({ locales: [...draft.locales, code] })} trail={code}>
								{localeName(code, code)}
							</MenuItem>
						))}
					</Menu>
				</div>
			) : null}
		</Section>
	);
}

function CollectionsTab() {
	const m = useMessages();
	const c = m.settings.collections;
	const fixtures = useFixtures();
	return (
		<>
			{Object.entries(fixtures.schema.collections).map(([key, collection]) => {
				const fields = Object.entries(collection.fields);
				return (
					<Section
						key={key}
						title={
							<span className="flex items-baseline gap-2">
								{collection.label ?? key}
								<span className="text-muted text-type-body">{c.fields(fields.length + (collection.body ? 1 : 0))}</span>
							</span>
						}
					>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead grow>{c.columns.label}</TableHead>
									<TableHead>{c.columns.key}</TableHead>
									<TableHead>{c.columns.type}</TableHead>
									<TableHead>{c.columns.required}</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{fields.map(([name, field]) => (
									<TableRow key={name}>
										<TableCell grow>{field.label ?? name}</TableCell>
										<TableCell>
											<span className="font-mono text-label text-type-label">{name}</span>
										</TableCell>
										<TableCell>
											{c.types[field.type] ?? field.type}
											{field.type === "relation" ? (
												<span className="text-muted">
													{" "}
													· {fixtures.schema.collections[field.to]?.label ?? field.to}
												</span>
											) : null}
										</TableCell>
										<TableCell>{"required" in field && field.required ? c.columns.required : null}</TableCell>
									</TableRow>
								))}
								{collection.body ? (
									<TableRow>
										<TableCell grow>{c.body}</TableCell>
										<TableCell>
											<span className="font-mono text-label text-type-label">body</span>
										</TableCell>
										<TableCell>{c.types.richtext}</TableCell>
										<TableCell />
									</TableRow>
								) : null}
							</TableBody>
						</Table>
					</Section>
				);
			})}
		</>
	);
}

function AdminTab() {
	const m = useMessages();
	const a = m.settings.admin;
	const fixtures = useFixtures();
	const navigate = useNavigate();
	const [language, setLanguage] = usePref("language");
	const [showPet, setShowPet] = usePref("showPet");
	return (
		<>
			<Section title={a.screen}>
				<div className="max-w-80">
					<Field label={a.language}>
						<Select
							size="lg"
							aria-label={a.language}
							value={language}
							onValueChange={(next) => setLanguage(next === "en" ? "en" : "ko")}
							options={[
								{ value: "ko", label: localeName("ko", "ko") },
								{ value: "en", label: localeName("en", "en") },
							]}
						/>
					</Field>
				</div>
				<Switch label={a.pet} checked={showPet} onCheckedChange={setShowPet} />
			</Section>
			<Section title={a.toolsTitle}>
				<p className="m-0 text-label text-type-body">{a.toolsDescription}</p>
				<EditorToolsCustomizer />
			</Section>
			<Section title={a.account}>
				<div className="flex items-center justify-between gap-4">
					<span className="text-type-body">{fixtures.admin.email}</span>
					<Button variant="secondary" onClick={() => navigate({ to: "/sign-in" })}>
						<Icon icon={LogOut} />
						{a.signOut}
					</Button>
				</div>
			</Section>
		</>
	);
}
