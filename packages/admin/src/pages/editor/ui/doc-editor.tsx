import type { Doc } from "../../../data/types.ts";
import { MediaWorkspace } from "../../../entities/media/ui/media-workspace.tsx";
import { BodyEditor } from "./body-editor.tsx";
import type { UploadFolder } from "./engine/use-body-uploads.ts";

export interface DocEditorProps {
	/** 처음 보일 문서. 다른 문서로 바꾸려면 `key`를 바꿔 새로 만든다. 고친 문서는 `onChange`로 받는다. */
	doc: Doc;
	/** 읽기만 하게 한다. 모습은 같고 고치는 것만 빠진다. */
	readOnly?: boolean;
	/** 좁은 모달 · 카드 안에서 왼쪽 블록 손잡이 여백 없이 컴팩트한 높이로 쓴다(`/` 메뉴와 서식 막대는 그대로 동작). */
	compact?: boolean;
	onChange?: (next: Doc) => void;
	/**
	 * 본문에 붙여넣거나 끌어 놓은 파일을 둘 미디어 폴더의 id, 또는 올릴 때마다 그 id를 찾아 주는 함수. 없으면 최상위에 둔다. 찾기가 실패하면
	 * 최상위로 대신하지 않고 올리지 못한 것으로 보여, 사용자가 다시 시도할 수 있다.
	 */
	uploadFolderId?: UploadFolder;
}

/** 플러그인 화면이 쓰는 본문 편집기. 글 편집기와 같은 블록 · 서식 · 미디어 고르기를 담는다. */
export function DocEditor({ uploadFolderId, ...body }: DocEditorProps) {
	return (
		<MediaWorkspace>
			<BodyEditor {...body} uploadFolder={uploadFolderId} />
		</MediaWorkspace>
	);
}
