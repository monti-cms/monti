import {
	Button,
	Card,
	ConfirmDialog,
	Dialog,
	EmptyState,
	Field,
	Icon,
	Input,
	Menu,
	MenuItem,
	SecretInput,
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
import { Check, Download, Ellipsis, Plus } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { TOOLS_TABS } from "../app/search.ts";
import type { ApiKey, Template } from "../data/types.ts";
import { blockText } from "../entities/entry/model/blocks.ts";
import { useFixtures, useUpdateFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import { useToast } from "../shared/ui/toast.ts";
import { AdminFrame, PageHeader, PageToast } from "./frame.tsx";

// 도구: API 키(서비스 검색 · OpenAI 호환 주소 지원)와 템플릿(새 템플릿 만들기 · 고치기 · 지우기) 탭.

const SERVICES = [
	{ value: "openai", label: "OpenAI" },
	{ value: "anthropic", label: "Anthropic" },
	{ value: "google", label: "Google AI Studio" },
	{ value: "openrouter", label: "OpenRouter" },
	{ value: "deepseek", label: "DeepSeek" },
	{ value: "groq", label: "Groq" },
	{ value: "mistral", label: "Mistral" },
	{ value: "xai", label: "xAI" },
	{ value: "custom", label: "OpenAI Compatible" },
] as const;

const serviceName = (service: string) => SERVICES.find((item) => item.value === service)?.label ?? service;

/** 지우기 확인. */
function RemoveConfirm({
	open,
	onCancel,
	title,
	description,
	label,
	onConfirm,
}: {
	open: boolean;
	onCancel: () => void;
	title: string;
	description?: string;
	label: string;
	onConfirm: () => void;
}) {
	const m = useMessages();
	return (
		<ConfirmDialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onCancel();
			}}
			title={title}
			description={description}
			confirmLabel={label}
			cancelLabel={m.cancel}
			danger
			onConfirm={onConfirm}
		/>
	);
}

export function ToolsScreen() {
	const { tab } = useParams({ from: "/frame/tools/$tab" });
	const m = useMessages();
	const navigate = useNavigate();
	const [toast, notify] = useToast();
	const [keyDialogTarget, setKeyDialogTarget] = useState<ApiKey | "new" | undefined>(undefined);
	const [editingTemplate, setEditingTemplate] = useState<Template | "new" | undefined>(undefined);

	return (
		<AdminFrame>
			<PageHeader title={m.nav.tools}>
				{tab === "keys" ? (
					<Button variant="primary" size="lg" onClick={() => setKeyDialogTarget("new")}>
						<Icon icon={Plus} />
						{m.keys.create}
					</Button>
				) : tab === "templates" ? (
					<Button variant="primary" size="lg" onClick={() => setEditingTemplate("new")}>
						<Icon icon={Plus} />
						{m.templates.create}
					</Button>
				) : null}
			</PageHeader>
			<div className="flex flex-col gap-4 pt-4 pb-16">
				<Tabs value={tab} onValueChange={(next: string) => navigate({ to: "/tools/$tab", params: { tab: next } })}>
					<TabList>
						{TOOLS_TABS.map((key) => (
							<Tab key={key} value={key}>
								{m.tools.tabs[key]}
							</Tab>
						))}
					</TabList>
				</Tabs>
				{tab === "keys" ? (
					<KeysTable notify={notify} onEdit={(key) => setKeyDialogTarget(key)} />
				) : tab === "templates" ? (
					<TemplatesTable notify={notify} onEdit={(template) => setEditingTemplate(template)} />
				) : (
					<DataTab notify={notify} />
				)}
			</div>
			<KeyDialog target={keyDialogTarget} onClose={() => setKeyDialogTarget(undefined)} notify={notify} />
			<TemplateDialog target={editingTemplate} onClose={() => setEditingTemplate(undefined)} notify={notify} />
			<PageToast toast={toast} />
		</AdminFrame>
	);
}

function DataTab({ notify }: { notify: (message: string) => void }) {
	const m = useMessages();
	const fixtures = useFixtures();
	const [includeMedia, setIncludeMedia] = useState(true);
	const exportBackup = () => {
		const payload = {
			exported_at: new Date().toISOString(),
			siteName: fixtures.siteName,
			siteRules: fixtures.siteRules,
			schema: fixtures.schema,
			entries: fixtures.entries,
			translations: fixtures.translations,
			folders: fixtures.folders,
			templates: fixtures.templates,
			...(includeMedia ? { media: fixtures.media } : {}),
		};
		if (typeof URL.createObjectURL === "function") {
			try {
				const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
				const url = URL.createObjectURL(blob);
				const link = document.createElement("a");
				link.href = url;
				link.download = `monti-backup-${new Date().toISOString().slice(0, 10)}.json`;
				link.click();
				URL.revokeObjectURL(url);
			} catch {
				notify(m.errors.unknown);
				return;
			}
		}
		notify(m.tools.data.exported);
	};
	return (
		<div className="max-w-160 pt-2">
			<Card level={1}>
				<section className="flex flex-col gap-5 p-6">
					<div className="flex flex-col gap-1.5">
						<h2 className="m-0 text-type-heading">{m.tools.data.title}</h2>
						<p className="m-0 text-label text-type-body">{m.tools.data.description}</p>
					</div>
					<Switch label={m.tools.data.includeMedia} checked={includeMedia} onCheckedChange={setIncludeMedia} />
					<div>
						<Button variant="primary" size="lg" onClick={exportBackup}>
							<Icon icon={Download} />
							{m.tools.data.exportButton}
						</Button>
					</div>
				</section>
			</Card>
		</div>
	);
}

function KeysTable({ notify, onEdit }: { notify: (message: string) => void; onEdit: (key: ApiKey) => void }) {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const [removing, setRemoving] = useState<ApiKey | undefined>(undefined);
	if (fixtures.keys.length === 0)
		return <EmptyState title={m.keys.empty.title} description={m.keys.empty.description} />;
	return (
		<>
			<Table layout="fixed" fixedColumnsWidth={44}>
				<TableHeader>
					<TableRow>
						<TableHead grow widthPercent={42}>
							{m.keys.columns.name}
						</TableHead>
						<TableHead widthPercent={22}>{m.keys.columns.service}</TableHead>
						<TableHead widthPercent={18}>{m.keys.columns.key}</TableHead>
						<TableHead widthPercent={18}>{m.keys.columns.created}</TableHead>
						<TableHead compact />
					</TableRow>
				</TableHeader>
				<TableBody>
					{fixtures.keys.map((key) => (
						<TableRow key={key.id}>
							<TableCell grow>
								<span className="font-semibold">{key.name}</span>
							</TableCell>
							<TableCell>{serviceName(key.service)}</TableCell>
							<TableCell>
								<span className="font-mono text-label text-type-label">•••• {key.last4}</span>
							</TableCell>
							<TableCell>
								<span className="text-label tabular-nums">{m.format.date(key.created_at)}</span>
							</TableCell>
							<TableCell compact>
								<Menu
									align="end"
									trigger={
										<Button variant="quiet" size="sm" iconOnly aria-label={m.keys.more(key.name)}>
											<Icon icon={Ellipsis} />
										</Button>
									}
								>
									<MenuItem onClick={() => onEdit(key)}>{m.keys.edit}</MenuItem>
									<MenuItem danger onClick={() => setRemoving(key)}>
										{m.keys.remove}
									</MenuItem>
								</Menu>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<RemoveConfirm
				open={removing !== undefined}
				onCancel={() => setRemoving(undefined)}
				title={m.keys.removeTitle(removing?.name ?? "")}
				description={m.keys.removeNote}
				label={m.keys.remove}
				onConfirm={() => {
					const id = removing?.id;
					update((prev) => ({ ...prev, keys: prev.keys.filter((key) => key.id !== id) }));
					setRemoving(undefined);
					notify(m.keys.removed);
				}}
			/>
		</>
	);
}

/** 키 넣기 · 바꾸기: 서비스를 검색해 고르거나 OpenAI 호환 주소를 직접 적고, 이름과 키를 붙여 넣는다. */
function KeyDialog({
	target,
	onClose,
	notify,
}: {
	target: ApiKey | "new" | undefined;
	onClose: () => void;
	notify: (message: string) => void;
}) {
	const m = useMessages();
	const update = useUpdateFixtures();
	const formId = useId();
	const editing = target !== undefined && target !== "new" ? target : undefined;
	const isKnownService = (value: string) => SERVICES.some((item) => item.value === value && item.value !== "custom");
	const [serviceQuery, setServiceQuery] = useState("");
	const [service, setService] = useState("openai");
	const [baseUrl, setBaseUrl] = useState("");
	const [name, setName] = useState("");
	const [secret, setSecret] = useState("");
	const [tried, setTried] = useState(false);

	const targetKey = target === undefined ? "closed" : target === "new" ? "new" : target.id;
	const [lastKey, setLastKey] = useState(targetKey);
	if (targetKey !== lastKey) {
		setLastKey(targetKey);
		setServiceQuery("");
		if (editing) {
			const known = isKnownService(editing.service);
			setService(known ? editing.service : "custom");
			setBaseUrl(known ? "" : editing.service);
			setName(editing.name);
		} else {
			setService("openai");
			setBaseUrl("");
			setName("");
		}
		setSecret("");
		setTried(false);
	}

	const needle = serviceQuery.trim().toLowerCase();
	const matchedServices = SERVICES.filter(
		(item) =>
			needle === "" ||
			item.label.toLowerCase().includes(needle) ||
			item.value.includes(needle) ||
			(item.value === "custom" && m.keys.form.customService.toLowerCase().includes(needle)),
	);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		setTried(true);
		if (name.trim() === "") return;
		if (!editing && secret.trim() === "") return;
		if (service === "custom" && baseUrl.trim() === "") return;
		const resolvedService = service === "custom" ? baseUrl.trim() : service;
		if (editing) {
			update((prev) => ({
				...prev,
				keys: prev.keys.map((item) =>
					item.id === editing.id
						? {
								...item,
								service: resolvedService,
								name: name.trim(),
								last4: secret.trim() === "" ? item.last4 : secret.trim().slice(-4),
							}
						: item,
				),
			}));
			notify(m.keys.updated);
		} else {
			const key: ApiKey = {
				id: crypto.randomUUID(),
				service: resolvedService,
				name: name.trim(),
				last4: secret.trim().slice(-4),
				created_at: new Date(),
			};
			update((prev) => ({ ...prev, keys: [key, ...prev.keys] }));
			notify(m.keys.added);
		}
		onClose();
	};
	return (
		<Dialog
			open={target !== undefined}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={editing ? m.keys.edit : m.keys.create}
			actions={
				<>
					<Button variant="quiet" onClick={onClose}>
						{m.cancel}
					</Button>
					<Button variant="primary" type="submit" form={formId}>
						{editing ? m.templates.form.save : m.keys.form.submit}
					</Button>
				</>
			}
		>
			<form id={formId} onSubmit={submit} className="flex flex-col gap-4">
				<Field label={m.keys.form.service}>
					<div className="flex flex-col gap-1.5">
						<Input
							size="sm"
							value={serviceQuery}
							placeholder={m.keys.form.serviceSearch}
							aria-label={m.keys.form.serviceSearch}
							onChange={(event) => setServiceQuery(event.target.value)}
						/>
						<div className="flex max-h-36 flex-col gap-0.5 overflow-y-auto rounded-lg border border-border bg-surface-1 p-1">
							{matchedServices.map((item) => (
								<button
									key={item.value}
									type="button"
									onClick={() => setService(item.value)}
									data-selected={service === item.value || undefined}
									className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm border-0 bg-transparent px-2 text-start font-sans text-ink text-type-menu hover:bg-hover data-selected:bg-selected data-selected:font-semibold"
								>
									{service === item.value ? <Icon icon={Check} size="sm" /> : <span className="size-3.5" />}
									<span>{item.value === "custom" ? m.keys.form.customService : item.label}</span>
								</button>
							))}
						</div>
					</div>
				</Field>
				{service === "custom" ? (
					<Field label={m.keys.form.baseUrl} error={tried && baseUrl.trim() === "" ? m.keys.form.required : undefined}>
						<Input
							size="lg"
							type="url"
							spellCheck={false}
							value={baseUrl}
							placeholder={m.keys.form.baseUrlPlaceholder}
							onChange={(event) => setBaseUrl(event.target.value)}
						/>
					</Field>
				) : null}
				<Field label={m.keys.form.name} error={tried && name.trim() === "" ? m.keys.form.required : undefined}>
					<Input size="lg" value={name} onChange={(event) => setName(event.target.value)} />
				</Field>
				<Field
					label={m.keys.form.secret}
					error={tried && !editing && secret.trim() === "" ? m.keys.form.required : undefined}
				>
					<SecretInput
						size="lg"
						autoComplete="off"
						placeholder={editing ? `•••• ${editing.last4}` : undefined}
						value={secret}
						onChange={(event) => setSecret(event.target.value)}
					/>
				</Field>
			</form>
		</Dialog>
	);
}

function TemplatesTable({
	notify,
	onEdit,
}: {
	notify: (message: string) => void;
	onEdit: (template: Template) => void;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const [removing, setRemoving] = useState<Template | undefined>(undefined);
	if (fixtures.templates.length === 0) {
		return <EmptyState title={m.templates.empty.title} description={m.templates.empty.description} />;
	}
	return (
		<>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead grow>{m.templates.columns.name}</TableHead>
						<TableHead>{m.templates.columns.collection}</TableHead>
						<TableHead>{m.templates.columns.updated}</TableHead>
						<TableHead compact />
					</TableRow>
				</TableHeader>
				<TableBody>
					{fixtures.templates.map((template) => (
						<TableRow key={template.id} onClick={() => onEdit(template)}>
							<TableCell grow>
								<span className="cursor-pointer font-semibold">{template.name}</span>
							</TableCell>
							<TableCell>{fixtures.schema.collections[template.collection]?.label ?? template.collection}</TableCell>
							<TableCell>
								<span className="text-label tabular-nums">{m.format.date(template.updated_at)}</span>
							</TableCell>
							<TableCell compact>
								{/* biome-ignore lint/a11y/noStaticElementInteractions: 줄 열기 클릭만 막는다. */}
								{/* biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 버튼이 받는다. */}
								<span className="inline-flex" onClick={(event) => event.stopPropagation()}>
									<Menu
										align="end"
										trigger={
											<Button variant="quiet" size="sm" iconOnly aria-label={m.templates.more(template.name)}>
												<Icon icon={Ellipsis} />
											</Button>
										}
									>
										<MenuItem onClick={() => onEdit(template)}>{m.templates.edit}</MenuItem>
										<MenuItem danger onClick={() => setRemoving(template)}>
											{m.templates.remove}
										</MenuItem>
									</Menu>
								</span>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<RemoveConfirm
				open={removing !== undefined}
				onCancel={() => setRemoving(undefined)}
				title={m.templates.removeTitle(removing?.name ?? "")}
				label={m.templates.remove}
				onConfirm={() => {
					const id = removing?.id;
					update((prev) => ({ ...prev, templates: prev.templates.filter((template) => template.id !== id) }));
					setRemoving(undefined);
					notify(m.templates.removed);
				}}
			/>
		</>
	);
}

/** 템플릿 만들기 · 고치기 대화상자. */
function TemplateDialog({
	target,
	onClose,
	notify,
}: {
	target: Template | "new" | undefined;
	onClose: () => void;
	notify: (message: string) => void;
}) {
	const m = useMessages();
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const formId = useId();
	const collections = Object.entries(fixtures.schema.collections).map(([key, item]) => ({
		value: key,
		label: item.label ?? key,
	}));
	const editing = target !== undefined && target !== "new" ? target : undefined;
	const [name, setName] = useState(editing?.name ?? "");
	const [collection, setCollection] = useState(editing?.collection ?? collections[0]?.value ?? "posts");
	const [bodyText, setBodyText] = useState(() =>
		(editing?.content?.blocks ?? []).map((block) => blockText(block)).join("\n\n"),
	);
	const [tried, setTried] = useState(false);

	// target이 바뀔 때 폼 값을 동기화한다.
	const targetKey = target === undefined ? "closed" : target === "new" ? "new" : target.id;
	const [lastKey, setLastKey] = useState(targetKey);
	if (targetKey !== lastKey) {
		setLastKey(targetKey);
		setName(editing?.name ?? "");
		setCollection(editing?.collection ?? collections[0]?.value ?? "posts");
		setBodyText((editing?.content?.blocks ?? []).map((block) => blockText(block)).join("\n\n"));
		setTried(false);
	}

	const initialBody = (editing?.content?.blocks ?? []).map((block) => blockText(block)).join("\n\n");
	const submit = (event: FormEvent) => {
		event.preventDefault();
		setTried(true);
		if (name.trim() === "") return;
		const paragraphs = bodyText
			.split(/\n{2,}/)
			.map((part) => part.trim())
			.filter(Boolean);
		const content =
			editing && bodyText === initialBody
				? editing.content
				: {
						blocks: paragraphs.map((text, index) => ({
							id: `tpl-${index + 1}`,
							type: "paragraph",
							content: [{ type: "text" as const, text }],
						})),
					};
		const now = new Date();
		if (editing) {
			update((prev) => ({
				...prev,
				templates: prev.templates.map((item) =>
					item.id === editing.id ? { ...item, name: name.trim(), collection, content, updated_at: now } : item,
				),
			}));
			notify(m.templates.saved);
		} else {
			const created: Template = {
				id: `tpl-${crypto.randomUUID().slice(0, 8)}`,
				name: name.trim(),
				collection,
				content,
				created_at: now,
				updated_at: now,
			};
			update((prev) => ({ ...prev, templates: [created, ...prev.templates] }));
			notify(m.templates.created);
		}
		onClose();
	};

	return (
		<Dialog
			open={target !== undefined}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={editing ? m.templates.editTitle : m.templates.createTitle}
			actions={
				<>
					<Button variant="quiet" onClick={onClose}>
						{m.cancel}
					</Button>
					<Button variant="primary" type="submit" form={formId}>
						{m.templates.form.save}
					</Button>
				</>
			}
		>
			<form id={formId} onSubmit={submit} className="flex flex-col gap-4">
				<Field label={m.templates.form.name} error={tried && name.trim() === "" ? m.keys.form.required : undefined}>
					<Input size="lg" value={name} onChange={(event) => setName(event.target.value)} />
				</Field>
				<Field label={m.templates.form.collection}>
					<Select
						size="lg"
						aria-label={m.templates.form.collection}
						value={collection}
						onValueChange={(next) => setCollection(next ?? collections[0]?.value ?? "posts")}
						options={collections}
					/>
				</Field>
				<Field label={m.templates.form.body}>
					<Textarea rows={5} value={bodyText} onChange={(event) => setBodyText(event.target.value)} />
				</Field>
			</form>
		</Dialog>
	);
}
