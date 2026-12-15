import { Button, FileBlockCard, UploadingImage } from "@monti-cms/ui";
import { LoaderCircle } from "lucide-react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { BodyUpload } from "./use-body-uploads.ts";

/** 본문에 올리는 중인 파일. 올리지 못하면 그 자리에서 다시 시도한다. */
export function UploadCard({ upload, onRetry }: { upload: BodyUpload; onRetry: () => void }) {
	const m = useMessages();
	const { file, failed, percent, preview } = upload;
	if (failed) {
		return (
			<FileBlockCard
				name={file.name}
				meta={m.editor.upload.failed}
				tone="danger"
				action={
					<Button size="sm" onClick={onRetry}>
						{m.list.retry}
					</Button>
				}
			/>
		);
	}
	if (preview) return <UploadingImage src={preview} progress={percent} label={m.editor.upload.progress} />;
	return (
		<FileBlockCard
			name={file.name}
			meta={m.editor.upload.progressMeta(percent)}
			icon={<LoaderCircle className="size-4 motion-safe:animate-spin" strokeWidth={1.75} aria-hidden="true" />}
		/>
	);
}
