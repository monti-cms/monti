# Monti

[English](README.md) | 한국어

개발자 블로그를 위한 CMS.

이름은 몽테뉴(Montaigne)를 줄인 것입니다. 이탈리아어로 "monti"는 "산들"이라는 뜻이기도 합니다.

## 상태: 다시 만드는 중

Monti는 다시 만들고 있습니다. 이전 패키지는 지웠고, 그것이 있는 마지막 커밋은 `9c69629f`입니다. core(`packages/core`)를 먼저
[`docs/refactor/core.md`](docs/refactor/core.md)대로 새로 쓰고, 나머지 패키지는 [`docs/refactor`](docs/refactor)의 각자 문서로 이어서 만듭니다.
이 README는 현재 개발 워크스페이스를 설명합니다.

- 설계는 [`docs/refactor`](docs/refactor)에 있습니다. `core.md`가 먼저이고, 이어지는 패키지마다 문서 하나입니다.
- 기준이 되는 화면은 디자인 시스템 Storybook의 기준 화면(`Screens/Reference`)입니다.

## 패키지

| 패키지 | 무엇인가 |
|---|---|
| [`@monti-cms/core`](packages/core) | 작업(`defineRead`, `defineWrite`, `defineEffect`), 작업을 돌리는 엔진(트랜잭션, 시험 실행, 이벤트), 공통 작업 명세 |
| [`@monti-cms/http`](packages/http) | 프레임워크 무관 HTTP·REST 입구, 세션 쿠키 처리, `MontiError` HTTP 상태 변환 |
| [`@monti-cms/cli`](packages/cli) | 명령줄 도구(작업 실행, 스키마 마이그레이션, 파일 정리, 관리자 플러그인 연결 준비) |
| [`@monti-cms/ui`](packages/ui) | 디자인 시스템. 토큰, 관리자 화면을 만드는 부품, 기준 화면 |
| [`@monti-cms/admin`](packages/admin) | 관리자 화면과 Next.js App Router 연결(`@monti-cms/admin/next`: `AdminPage`, `adminRoute`, `isDraftPreview`, 캐시 갱신. `withMonti`는 `@monti-cms/admin/next/config`) |
| [`@monti-cms/render`](packages/render) | 문서 순회 및 HTML·React 렌더러 |
| [`@monti-cms/transfer`](packages/transfer) | 공개 코어 Operation 기반 내보내기·가져오기 묶음 |
| [`@monti-cms/revisions`](packages/revisions) | 글 리비전 이력, 비교, 복원 |
| [`@monti-cms/inbox`](packages/inbox) | 개인 자료 수집과 보관 |
| [`@monti-cms/ai`](packages/ai) | 어시스턴트. 사이트의 기능 위에서 모델을 돌리고, 검토할 제안을 돌려준다 |
| [`@monti-cms/storage-s3`](packages/storage-s3) | S3와 그 API를 말하는 저장소(Cloudflare R2, MinIO)에 미디어 파일을 둡니다. 파일은 브라우저에서 버킷으로 곧장 올라갑니다 |
| [`@monti-cms/seo`](packages/seo) | SEO. 스키마에 펼치는 필드 프리셋, 사이트 페이지의 `seoOf`와 `pageMetadata`, 편집기의 실시간 미리보기 |
| [`@monti-cms/mdx`](packages/mdx) | Markdown/MDX 변환, `.mdx` 내보내기 · 가져오기, 편집기의 `MDX로 보기` 화면 |
| [`@monti-cms/blocks`](packages/blocks) | 확장 블록(콜아웃, 탭, 단 나누기, 접기, 코드 탐색기, 수식, Mermaid, 차트)과 마크(툴팁, 글자 색)의 데이터 계약 |

[`examples/blog`](examples/blog)는 `@monti-cms/admin/next`로 Monti를 붙인 전체 Next.js 블로그 예제다.

## 시작하기

이 개발 브랜치의 패키지는 비공개 워크스페이스 패키지입니다. Node.js 24, pnpm 10.14.0, PostgreSQL을 갖추고 소스부터 시작합니다.

```sh
git clone --branch dev https://github.com/monti-cms/monti.git
cd monti
pnpm install --frozen-lockfile
cd examples/blog
```

[예제 블로그 실행 안내](examples/blog/README.ko.md#띄우기)에 따라 DB를 설정하고 사이트를 띄워 첫 글을 발행합니다. 예제의
`monti.config.ts`, `monti.schema.ts`, SQL 마이그레이션과 Next.js 경로는 직접 확인하고 수정할 수 있는 프로젝트 파일입니다.
예제의 관리자 화면은 예제에 설정된 Tailwind CSS v4를 사용합니다.

[CLI](packages/cli/README.ko.md)는 프로젝트 폴더에서 실행합니다. 이미 설정된 환경 변수, `.env.local`, `.env` 순서로 읽습니다.
`examples/blog` 안에서 `pnpm exec monti --help`로 명령 목록을, `pnpm exec monti spec`으로 작업 명세를 확인할 수 있습니다.

## 개발

저장소 루트에서 실행합니다.

```sh
pnpm install --frozen-lockfile
pnpm lint                # 린트 (pnpm lint:fix로 고침)
pnpm typecheck           # 워크스페이스 패키지 타입 검사
pnpm --filter @monti-cms/admin exec playwright install --only-shell chromium
TEST_DATABASE_URL=postgres://localhost/postgres pnpm test
pnpm --filter @monti-cms/ui storybook
```

테스트 전용 PostgreSQL 서버를 쓰고 실제 주소를 `TEST_DATABASE_URL`에 적습니다. 접속 계정은 임시 테스트 DB를 만들고 지울
권한이 있어야 합니다. Linux의 Chromium 시스템 의존성 설치도 CI 워크플로를 참고합니다. UI 브라우저 테스트는 `pnpm test:stories`로 실행합니다. 운영 블로그는
예제 안내대로 DB 마이그레이션을 적용한 후 빌드합니다.

커밋하면 코드 검사(lint-staged), 의존 규칙 검사, 커밋 메시지 검사(commitlint)가 저절로 실행됩니다. 커밋 메시지는 영어로
`type(scope): subject`처럼 씁니다(예: `feat(core): add thing`). scope 목록은 `commitlint.config.mjs`에 있습니다.

## 미디어 저장소

사이트의 `monti.config.ts`에서 `storage`에 `StorageAdapter`를 지정합니다. [예제 블로그](examples/blog/lib/files/storage.ts)는 자체
폴더 저장소와 파일을 받고 내주는 [미디어 경로](examples/blog/app/media/%5Bkey%5D/route.ts)를 제공합니다. 이는 예제 코드이며
core가 제공하는 기본 저장소는 아닙니다.

S3와 호환 저장소(Cloudflare R2, MinIO)는 [`@monti-cms/storage-s3`](packages/storage-s3)의 `s3Storage()`를 사용합니다. 파일은
브라우저에서 버킷으로 곧장 올라갑니다. 사이트의 설정에 직접 연결합니다. `storage`를 설정하지 않아도 사이트는 돌지만
미디어를 올릴 수는 없습니다.

## 라이선스

[MIT](LICENSE)
