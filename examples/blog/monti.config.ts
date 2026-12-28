import type { MontiConfig } from "@monti-cms/core";
import { revisions } from "@monti-cms/revisions";
import { transfer } from "@monti-cms/transfer";
import { localFiles } from "./lib/files/storage";
import { entryPath } from "./site/paths";

// 사이트가 Monti를 돌리는 법. `name`은 개발 서버에서 관리자의 설정이 고쳐 쓰므로 글자 그대로 둔다.
export default {
	name: "Monti 블로그",
	// 구조와 이름은 개발 서버(`next dev`)에서만 바뀐다. 운영과 `monti` 명령은 마이그레이션 파일을 따른다.
	dev: process.env.NODE_ENV === "development",
	// 미디어 파일을 이 컴퓨터의 폴더에 둔다. `MONTI_STORAGE=off`면 저장소 없이 돈다.
	storage: process.env.MONTI_STORAGE === "off" ? undefined : localFiles,
	// 관리자의 `미리보기`가 여는 주소. 글마다 언어에 맞는 사이트의 주소다.
	preview: { post: entryPath, memo: entryPath, category: entryPath },
	plugins: [
		revisions({
			onError: (error, event) => console.error("발행 이력을 기록하지 못했다:", event.operation, error),
		}),
		transfer(),
	],
} satisfies MontiConfig;
