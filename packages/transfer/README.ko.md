# `@monti-cms/transfer`

Monti 콘텐츠 내보내기·가져오기 코어 플러그인과 파일·미디어·형식 보조 도구 패키지입니다.

`transfer()` 플러그인으로 `data.export`(`read`)와 `data.import`(`write`)를 표준 Monti Operation으로 등록합니다. 별도 배선 없이 `@monti-cms/cli`(`monti data export`, `monti data import --input - --dry-run`), `@monti-cms/http`(`POST /api/data/export`, `POST /api/data/import?dryRun=true`), `monti.dryRun`, `monti.spec()`가 모두 같은 파이프라인으로 동작하며 DB 테이블에 직접 쓰지 않습니다.

## 사용법

### 1. 플러그인 등록

```ts
import { migrateMonti, startMonti } from "@monti-cms/core";
import { transfer } from "@monti-cms/transfer";

const config = {
	name: "내 블로그",
	plugins: [transfer()],
};

await migrateMonti({ db, schema, config });
const monti = await startMonti({ db, schema, config });
```

### 2. Operation 직접 호출 (JSON 번들)

```ts
import { dataOf } from "@monti-cms/transfer";

// 글의 비교 버전은 번들에 넣지 않습니다. 가져오기에서 대상 DB의 새 버전을 사용합니다.
const bundle = await dataOf(monti).export({ collections: ["posts"] });

// 롤백되는 트랜잭션으로 가져오기 미리 확인
const preview = await monti.dryRun((tx) => dataOf(tx).import({ bundle }));

// 한 트랜잭션으로 원자적 복원
const result = await dataOf(monti).import({ bundle });
```

`transfer()`를 등록하면 `@monti-cms/cli`와 `@monti-cms/http`에서도 같은 작업이 자동으로 열립니다:

```bash
monti data export > bundle.json
jq '{ bundle: . }' bundle.json | monti data import --input - --dry-run
```

> 참고: `@monti-cms/http`는 JSON 요청 본문을 1 MiB로 제한합니다. 대용량 전체 복원은 CLI, `importFrom`, 또는 `collections` 분할 내보내기/가져오기를 사용하세요.

### 3. 디렉터리·미디어 바이너리 백업 (`exportTo` / `importFrom`)

```ts
import { dirSource, dirTarget, exportTo, importFrom } from "@monti-cms/transfer";

// 콘텐츠 내보내기 + 미디어 바이너리 다운로드 후 디렉터리에 저장
await exportTo(monti, dirTarget("./backup"), { maxMediaBytes: 25 * 1024 * 1024 });

// 외부 미디어 업로드와 DB 변경 없이 파일 가져오기 시험 실행
await importFrom(monti, dirSource("./backup"), { dryRun: true });

// 미디어 업로드 후 콘텐츠를 원자적으로 복원
const imported = await importFrom(monti, dirSource("./backup"));
```

## 공개 API

- `transfer()`: `data.export`(읽기)와 `data.import`(쓰기)를 등록하는 코어 서버 플러그인. 단방향 `ctx.core` 공개 작업만 사용하며 민감 리소스(`admin`, `session`, `api_keys`, `config.storage`, `config.plugins`)는 내보내지 않습니다.
- `dataOf(monti)` / `dataOf(tx)`: `data.export`와 `data.import`를 타입 안전하게 꺼내는 보조 함수(`monti.dryRun` 클라이언트에서는 `import`만 노출).
- `exportTo(monti, target, options?)`: `data.export`로 번들을 수집하고 미디어 바이너리를 내려받아(`http:`/`https:` 검증, 리다이렉트 차단, `maxMediaBytes` 제한) 지정한 `format`(기본 `jsonFormat`)으로 기록합니다.
- `importFrom(monti, source, options?)`: `format`(기본 `jsonFormat`)으로 번들을 읽고 미디어 파일을 검증한 뒤 `media.startUpload`로 업로드하고(`dryRun: true`일 때는 생략) `data.import`로 복원합니다.
- `jsonFormat`: `manifest.json`, `folders.json`, `media.json`, `templates.json`, 컬렉션별 `entries/*.json`으로 저장하는 기본 `TransferFormat`.
- `dirTarget(rootDir)` / `dirSource(rootDir)`: 경로 탈출, `rootDir` 밖 심볼릭 링크 이탈, 읽기 전 `maxBytes` 초과를 차단하는 로컬 디렉터리 어댑터.
- `memoryStore(initial?)`: 테스트와 커스텀 파이프라인을 위한 메모리 `TransferTarget & TransferSource` 어댑터.
- `TransferFormat`: `@monti-cms/mdx` 등 외부 형식을 연결하기 위한 플러그형 형식 인터페이스(`write` / `read`).
