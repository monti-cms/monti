import {
	Button,
	Field,
	Icon,
	Input,
	SecretInput,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@monti-cms/shared-ui";
import { Banner, ConfirmDialog, Dialog } from "@monti-cms/ui";
import { Check, Copy, Plus } from "lucide-react";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import type { ApiKey } from "../../data/types.ts";
import { useMessages } from "../../i18n/i18n.tsx";
import { MontiEmpty, ScreenPage, useAsk } from "../page.tsx";

/** 새 키의 입력: 이름과 서비스. */
interface KeyInput {
	name: string;
	service: string;
}

/** 방금 만든 키: 이 창에서 한 번만 보이는 키 값. */
export interface CreatedKey {
	name: string;
	secret: string;
}

export interface ApiKeysViewProps {
	keys: readonly ApiKey[];
	/** `새 키 만들기` 창에서 두 칸을 채우고 `만들기`를 누르면 부른다. */
	onCreate: (input: KeyInput) => void;
	/** 방금 만든 키. 있으면 창이 그 키 값을 한 번 보이는 단계가 된다. */
	created?: CreatedKey;
	onCopySecret: (secret: string) => void;
	/** 키 값을 보인 창을 닫았을 때. 그 뒤로 키 값은 다시 보이지 않는다. */
	onCreatedClose: () => void;
	/** 확인 창에서 `폐기`를 누른 뒤에 부른다. */
	onRevoke: (id: string) => void;
	/** 처음부터 `새 키 만들기` 창이 열려 있다(이야기용). */
	defaultCreating?: boolean;
	/** 바닥에 잠깐 뜨는 완료 알림. */
	toast?: string;
	/** 머리 끝 칸: Monti AI 알약. */
	headerEnd?: ReactNode;
}

/**
 * API 키: 머리(제목 · 개수 · `+ 새 키 만들기` · Monti AI), 키 표(이름 · 서비스 · 끝 네 자리 · 만든 날 · 폐기).
 * 새 키는 창에서 이름 · 서비스를 받아 만들고, 만든 키 값은 그 창에서 한 번만 보인다. 폐기는 확인 창으로 한 번 더 묻는다.
 */
export function ApiKeysView({
	keys,
	onCreate,
	created,
	onCopySecret,
	onCreatedClose,
	onRevoke,
	defaultCreating = false,
	toast,
	headerEnd,
}: ApiKeysViewProps) {
	const messages = useMessages();
	const t = messages.keys;
	const [creating, setCreating] = useState(defaultCreating);
	const revoking = useAsk<ApiKey>();
	const finish = () => {
		setCreating(false);
		if (created !== undefined) onCreatedClose();
	};
	return (
		<ScreenPage
			title={messages.pages.keys}
			count={t.count(keys.length)}
			actions={
				<Button variant="primary" size="lg" onClick={() => setCreating(true)}>
					<Icon icon={Plus} />
					{t.create}
				</Button>
			}
			headerEnd={headerEnd}
			toast={toast}
		>
			{keys.length === 0 ? (
				<MontiEmpty title={t.empty.title} description={t.empty.description} />
			) : (
				<div className="pb-6">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead grow>{t.columns.name}</TableHead>
								<TableHead>{t.columns.service}</TableHead>
								<TableHead>{t.columns.key}</TableHead>
								<TableHead>{t.columns.created}</TableHead>
								<TableHead compact />
							</TableRow>
						</TableHeader>
						<TableBody>
							{keys.map((key) => (
								<TableRow key={key.id}>
									<TableCell grow>
										<span className="block min-w-0 truncate font-semibold">{key.name}</span>
									</TableCell>
									<TableCell>
										<span className="block max-w-60 truncate text-label">{key.service}</span>
									</TableCell>
									<TableCell>
										<span className="font-mono text-label text-type-label">•••• {key.last4}</span>
									</TableCell>
									<TableCell>
										<span className="text-label tabular-nums">{messages.format.date(key.created_at)}</span>
									</TableCell>
									<TableCell compact>
										<Button variant="danger" size="sm" onClick={() => revoking.ask(key)}>
											{t.revoke}
										</Button>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			<Dialog
				open={creating || created !== undefined}
				onOpenChange={(open) => {
					if (!open) finish();
				}}
				title={created === undefined ? t.create : t.reveal.title}
				actions={
					created === undefined ? (
						<CreateActions onCancel={finish} />
					) : (
						<Button variant="primary" onClick={finish}>
							{t.reveal.done}
						</Button>
					)
				}
			>
				{created === undefined ? (
					<CreateForm onCreate={onCreate} />
				) : (
					<Reveal created={created} onCopy={() => onCopySecret(created.secret)} />
				)}
			</Dialog>
			<ConfirmDialog
				open={revoking.open}
				onOpenChange={(open) => {
					if (!open) revoking.close();
				}}
				title={t.revokeTitle(revoking.subject?.name ?? "")}
				description={t.revokeNote}
				confirmLabel={t.revoke}
				cancelLabel={messages.cancel}
				danger
				onConfirm={() => {
					if (revoking.subject !== undefined) onRevoke(revoking.subject.id);
					revoking.close();
				}}
			/>
		</ScreenPage>
	);
}

/** 만들기 창의 폼 id: 창 바닥의 `만들기`가 이 폼을 보낸다. */
const FORM_ID = "monti-create-key";

function CreateActions({ onCancel }: { onCancel: () => void }) {
	const messages = useMessages();
	return (
		<>
			<Button variant="quiet" onClick={onCancel}>
				{messages.cancel}
			</Button>
			<Button variant="primary" type="submit" form={FORM_ID}>
				{messages.keys.form.submit}
			</Button>
		</>
	);
}

/** 이름 · 서비스. 빈 칸이 있으면 `만들기`를 눌렀을 때 그 칸 아래에 알린다. */
function CreateForm({ onCreate }: { onCreate: (input: KeyInput) => void }) {
	const t = useMessages().keys.form;
	const [input, setInput] = useState<KeyInput>({ name: "", service: "" });
	const [tried, setTried] = useState(false);
	const missing = (value: string) => (tried && value.trim() === "" ? t.required : undefined);
	const submit = (event: FormEvent) => {
		event.preventDefault();
		setTried(true);
		if (input.name.trim() === "" || input.service.trim() === "") return;
		onCreate({ name: input.name.trim(), service: input.service.trim() });
	};
	return (
		<form id={FORM_ID} onSubmit={submit} noValidate className="flex flex-col gap-3">
			<Field label={t.name} error={missing(input.name)}>
				<Input value={input.name} onChange={(event) => setInput({ ...input, name: event.target.value })} />
			</Field>
			<Field label={t.service} error={missing(input.service)}>
				<Input
					value={input.service}
					placeholder="openai"
					onChange={(event) => setInput({ ...input, service: event.target.value })}
				/>
			</Field>
		</form>
	);
}

/** 방금 만든 키 값을 한 번 보인다: 경고 띠, 가린 키 값(보기), 복사. */
function Reveal({ created, onCopy }: { created: CreatedKey; onCopy: () => void }) {
	const t = useMessages().keys.reveal;
	const secretId = useId();
	const [copied, setCopied] = useState(false);
	return (
		<div className="flex flex-col gap-3">
			<Banner>{t.notice}</Banner>
			<label htmlFor={secretId} className="text-label text-type-label">
				{t.secret(created.name)}
			</label>
			<div className="flex items-center gap-2">
				<div className="min-w-0 flex-1">
					<SecretInput id={secretId} value={created.secret} readOnly />
				</div>
				<Button
					variant="secondary"
					onClick={() => {
						onCopy();
						setCopied(true);
					}}
				>
					<Icon icon={copied ? Check : Copy} />
					{copied ? t.copied : t.copy}
				</Button>
			</div>
		</div>
	);
}
