import { isComposingKey } from "@monti-cms/admin";
import { Banner, Button, Icon, SearchInput, Skeleton, Thumbnail, Tooltip } from "@monti-cms/ui";
import { Link2, Upload } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";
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
	value: string;
	onValueChange: (value: string) => void;
	capture: ReturnType<typeof useCapture>;
	hasStorage: boolean | undefined;
}

/** 찾기와 남기기를 한 칸에서: 적은 말로 목록을 찾고, 그대로 메모나 링크로 저장한다. */
export function Omnibar({ value, onValueChange, capture, hasStorage }: OmnibarProps) {
	const { m } = useInboxUi();
	const input = parseOmniInput(value);
	const preview = useLinkPreview(input);
	const latest = useRef(value);
	latest.current = value;
	const save = () => {
		if (input.kind === "empty") return;
		const submitted = value;
		// 저장이 끝나기 전에 새로 적은 글은 지우지 않는다.
		void capture.save(input, preview.data, () => {
			if (latest.current === submitted) onValueChange("");
		});
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement) || isComposingKey(event)) return;
		// 일반 텍스트 검색 중 습관적 Enter로 메모가 생기지 않게, 메모는 단추나 Cmd/Ctrl+Enter로만 저장한다.
		if (input.kind === "memo" && !(event.metaKey || event.ctrlKey)) return;
		event.preventDefault();
		save();
	};
	return (
		<search className="flex flex-col gap-2" onKeyDown={onKeyDown}>
			<div className="flex items-center gap-2">
				<SearchInput
					value={value}
					onValueChange={onValueChange}
					placeholder={m.omnibar}
					aria-label={m.omnibar}
					clearLabel={m.clear}
					name="inbox"
				/>
				{input.kind === "empty" ? null : (
					<Button variant="primary" loading={capture.saving} onClick={save}>
						{input.kind === "link" ? m.saveLink : m.saveMemo}
					</Button>
				)}
				<UploadButton loading={capture.uploading} hasStorage={hasStorage} onUpload={capture.upload} />
			</div>
			{input.kind === "link" ? <LinkPreview input={input} preview={preview} /> : null}
			{capture.error ? <Banner tone="error">{capture.error}</Banner> : null}
		</search>
	);
}
