import { Button, FileBlockCard, Icon, UploadingImage } from "@monti-cms/ui";
import { LoaderCircle, X } from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { BodyUpload } from "./use-body-uploads.ts";

/** 본문에 올리는 중인 파일. 올리는 동안 그만둘 수 있고, 올리지 못하면 그 자리에서 다시 시도하거나 뺀다. */
export function UploadCard({
	upload,
	onRetry,
	onDismiss,
}: {
	upload: BodyUpload;
	onRetry: () => void;
	onDismiss: () => void;
}) {
	const m = useMessages();
	const { file, failed, percent, preview } = upload;
	const dismiss = (
		<Button
			size="sm"
			iconOnly
			aria-label={failed ? m.editor.upload.dismiss : m.editor.upload.cancel}
			onClick={onDismiss}
		>
			<Icon icon={X} size="sm" />
		</Button>
	);
	if (failed) {
		return (
			<FileBlockCard
				name={file.name}
				meta={m.editor.upload.failed}
				tone="danger"
				action={
					<>
						<Button size="sm" onClick={onRetry}>
							{m.list.retry}
						</Button>
						{dismiss}
					</>
				}
			/>
		);
	}
	if (preview) {
		return <UploadingImage src={preview} progress={percent} label={m.editor.upload.progress} action={dismiss} />;
	}
	return (
		<FileBlockCard
			name={file.name}
			meta={m.editor.upload.progressMeta(percent)}
			icon={<LoaderCircle className="size-4 motion-safe:animate-spin" strokeWidth={1.75} aria-hidden="true" />}
			action={dismiss}
		/>
	);
}
