import { isComposingKey } from "@monti-cms/admin";
import { Banner, Button, Icon, Input, Skeleton, Thumbnail, Tooltip } from "@monti-cms/ui";
import { Link2, Upload } from "lucide-react";
import { type KeyboardEvent, useRef, useState } from "react";
import { type OmniInput, parseOmniInput } from "../model/capture.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { safeUrl, siteOf } from "./item-text.ts";
import { type useCapture, useLinkPreview } from "./use-capture.ts";

/** 저장할 링크의 미리보기. 읽지 못했어도 주소는 저장할 수 있다. */
function LinkPreview({
	input,
	preview: { data, isError },
}: {
	input: Extract<OmniInput, { kind: "link" }>;
	preview: ReturnType<typeof useLinkPreview>;
}) {
	const { m } = useInboxUi();
	if (!data && !isError) {
		return (
			<div role="status" aria-label={m.loading}>
				<Skeleton corner="control" height="control" motion="pulse" />
			</div>
		);
	}
	const image = safeUrl(data?.image);
	return (
		<div role="status" className="flex h-8 min-w-0 items-center gap-2.5 px-2 text-type-menu">
			<Thumbnail>
				{image ? <img src={image} alt="" className="size-full object-cover" /> : <Icon icon={Link2} size="sm" />}
			</Thumbnail>
			<span className="truncate font-semibold">{data ? data.title || data.url : input.url}</span>
			<span className="shrink-0 text-ink-soft text-type-label">{data ? siteOf(data) : m.previewError}</span>
		</div>
	);
}

/** 파일 고르기 단추. 저장소가 없는 사이트에서는 눌리지 않고, 까닭을 이름과 말풍선으로 알린다. */
function UploadButton({ loading, hasStorage, onUpload }: UploadProps) {
	const { m } = useInboxUi();
	const input = useRef<HTMLInputElement>(null);
	const blocked = hasStorage === false;
	const button = (
		<Button
			iconOnly
			aria-label={m.upload}
			aria-description={blocked ? m.noStorage : undefined}
			disabled={!hasStorage}
			loading={loading}
			onClick={() => input.current?.click()}
		>
			{loading ? null : <Icon icon={Upload} />}
		</Button>
	);
	return (
		<>
			<input
				ref={input}
				type="file"
				name="files"
				multiple
				tabIndex={-1}
				aria-hidden="true"
				disabled={!hasStorage}
				className="sr-only"
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					if (files.length > 0) onUpload(files);
					event.target.value = "";
				}}
			/>
			{/* 눌리지 않는 단추는 가리킴도 초점도 받지 않아, 감싼 칸이 말풍선을 연다. */}
			<Tooltip label={blocked ? m.noStorage : m.upload} focusable={blocked}>
				<span className="inline-flex">{button}</span>
			</Tooltip>
		</>
	);
}

interface UploadProps {
	loading: boolean;
	hasStorage: boolean | undefined;
	onUpload: (files: readonly File[]) => void;
}

export interface OmnibarProps {
	capture: ReturnType<typeof useCapture>;
	hasStorage: boolean | undefined;
	/** 조각을 새로 만든 직후 알린다(보관됨 탭 등에서 안내 토스트 표시용). */
	onCreated?: () => void;
}

/** 빠른 캡처 전용 바: 메모를 적거나 링크를 붙여넣고 Enter로 바로 남기며, 파일을 올린다. 검색과 분리되어 있다. */
export function Omnibar({ capture, hasStorage, onCreated }: OmnibarProps) {
	const { m } = useInboxUi();
	const [value, setValue] = useState("");
	const input = parseOmniInput(value);
	const preview = useLinkPreview(input);
	const latest = useRef(value);
	latest.current = value;
	const save = () => {
		if (input.kind === "empty") return;
		const submitted = value;
		// 저장이 끝나기 전에 새로 적은 글은 지우지 않는다.
		void capture.save(input, preview.data, () => {
			if (latest.current === submitted) setValue("");
			onCreated?.();
		});
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement) || isComposingKey(event)) return;
		event.preventDefault();
		save();
	};
	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center gap-2">
				<div className="min-w-0 flex-1">
					<Input
						name="capture"
						value={value}
						onValueChange={setValue}
						onKeyDown={onKeyDown}
						placeholder={m.omnibar}
						aria-label={m.omnibar}
					/>
				</div>
				{input.kind === "empty" ? null : (
					<Button variant="primary" loading={capture.saving} onClick={save}>
						{input.kind === "link" ? m.saveLink : m.saveMemo}
					</Button>
				)}
				<UploadButton
					loading={capture.uploading}
					hasStorage={hasStorage}
					onUpload={(files) => capture.upload(files, onCreated)}
				/>
			</div>
			{input.kind === "link" ? <LinkPreview input={input} preview={preview} /> : null}
			{capture.error ? <Banner tone="error">{capture.error}</Banner> : null}
		</div>
	);
}
