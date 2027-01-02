import { Banner, Button, Icon, ScrollArea } from "@monti-cms/ui";
import { X } from "lucide-react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import type { UploadFailure, UploadFailureReport } from "../api/upload.ts";

function failureText(m: Messages, { filename, details }: UploadFailure): string {
	switch (details?.reason) {
		case "upload_mime_not_allowed":
			return m.media.uploadMimeError(filename);
		case "upload_size_out_of_range":
			return m.media.uploadSizeError(filename, details.min_bytes, details.max_bytes);
		default:
			return m.media.uploadError(filename);
	}
}

/** 한 업로드 묶음의 실패 안내. 길거나 많은 파일명도 접지 않고 한곳에서 확인한다. */
export function UploadFailureNotice({ report, onDismiss }: { report: UploadFailureReport; onDismiss: () => void }) {
	const m = useMessages();
	return (
		<Banner tone="error">
			<div className="flex min-w-0 items-start gap-2">
				<div className="min-w-0 flex-1">
					{report.succeeded > 0 || report.failed.length > 1 ? (
						<div>{m.media.uploadFailureCount(report.succeeded, report.failed.length)}</div>
					) : null}
					<div className="flex max-h-40 min-h-0 flex-col">
						<ScrollArea corner="none">
							<ul className="m-0 list-none p-0">
								{report.failed.map((failure) => (
									<li key={failure.id} className="wrap-anywhere">
										{failureText(m, failure)}
									</li>
								))}
							</ul>
						</ScrollArea>
					</div>
				</div>
				<Button variant="quiet" size="xs" iconOnly aria-label={m.media.uploadNoticeClose} onClick={onDismiss}>
					<Icon icon={X} size="sm" />
				</Button>
			</div>
		</Banner>
	);
}
