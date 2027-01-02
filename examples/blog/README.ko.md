# 예제 블로그

Next.js에 Monti를 붙인 온전한 CMS 사이트다. 글(`/posts/:slug`), 메모(`/notes/:slug`), 카테고리(`/categories/:slug`)가 있고, 한국어가
원문이며 영어와 일본어 번역이 있다(`/en/…`, `/ja/…`). 관리자는 `/admin`이다. Node.js 24와 pnpm, PostgreSQL을 쓴다. 미디어 파일은 이
컴퓨터의 폴더에 둔다.

## 띄우기

### 1. 소스 받기

Node.js 24, pnpm 10.14.0을 설치하고, 실행 중인 PostgreSQL 서버와 사이트 DB에 접속해 준비할 수 있는 계정을 갖춘다.
워크스페이스를 받아 저장소 루트에서 설치한다.

```sh
git clone --branch dev https://github.com/monti-cms/monti.git
cd monti
pnpm install --frozen-lockfile
cd examples/blog
```

루트 README를 따라 이미 `examples/blog`에 들어왔다면 이 단계는 건너뛴다. 아래 명령은 모두 이 폴더에서 실행한다.

### 2. 빈 DB 설정하기

`monti_blog`라는 빈 DB를 만든다. 예를 들어 로컬 PostgreSQL 서버에서 DB 생성 권한이 있는 계정을 쓴다면 다음처럼 실행한다.

```sh
createdb -h localhost monti_blog
cp .env.example .env.local
openssl rand -hex 32
```

`.env.local`을 열어 `DATABASE_URL`에 실제 PostgreSQL 접속 주소(필요한 사용자 이름, 비밀번호, 포트 포함)를 적고,
`MONTI_SECRET`에 생성한 무작위 값을 붙여 넣는다. 외부 DB 서비스를 쓴다면 `createdb` 대신 서비스에서 빈 DB를 만든다.
DB가 없거나 연결되지 않으면 DB를 만들거나 주소를 고친 뒤 Monti를 시작한다.

### 3. 운영 방식으로 첫 글이 있는 로컬 사이트 띄우기

기존 사이트를 사본 버전 저장 구조가 도입된 릴리스로 업그레이드할 때는 이전 Monti 서버를 중지한 뒤 새 마이그레이션을 적용하고 새 릴리스를 시작한다. 이전 바이너리가 업그레이드된 DB에 쓰지 않도록 한다.

저장소에 포함된 마이그레이션을 적용하고 관리자를 만든 뒤 첫 글을 작성한다. 관리자 생성 명령은 대화형 터미널에서 비밀번호를 묻는다.

```sh
pnpm db:migrate
pnpm exec monti admin create --email you@example.com
pnpm exec monti entries create --input '{"collection":"post","locale":"ko","slug":"hello","fields":{"title":"Hello Monti","summary":"First post"}}'
```

새 작업본 결과 JSON의 `id`와 `version`을 복사하여 아래 `POST_ID`와 `DRAFT_VERSION` 대신 넣는다. 아직 발행본이 없어 `published_version: null`이므로 `expected_published_version: null`을 명시한다. 빌드가 DB에서 첫 화면과 글 목록을 읽으므로 먼저 글을 발행한다. 버전 충돌이 나면 자동으로 재시도하지 말고 최신 작업본을 확인한다.

```sh
pnpm exec monti entries publish --input '{"id":"POST_ID","locale":"ko","expected_version":"DRAFT_VERSION","expected_published_version":null}'
pnpm build
pnpm start --hostname 127.0.0.1
```

[첫 글](http://localhost:3000/posts/hello)과 [첫 화면](http://localhost:3000)에서 글을 확인한다. [관리자](http://localhost:3000/admin)에서
정한 이메일과 비밀번호로 로그인하여 사이트를 편집하고 다른 글을 발행할 수 있다. 운영 사이트에서는 구조가 잠긴다.
관리자는 사이트를 공개하기 전에 만든다. 관리자가 아직 없으면 API에 닿는 누구나 만들 수 있다.

### 4. 개발하기

운영 사이트와 다른 빈 DB(예: `monti_blog_dev`)를 만들고 `.env.local`의 `DATABASE_URL`에 그 DB를 적는다. 운영 DB를 사용하지 않는다.
`examples/blog`에서 실행한다.

```sh
createdb -h localhost monti_blog_dev
# .env.local의 DATABASE_URL을 monti_blog_dev 접속 주소로 수정한다.
pnpm dev --hostname 127.0.0.1
```

`http://localhost:3000/`가 제대로 열릴 때까지 기다린다(DB의 표가 준비되어야 한다). 그다음 같은 `examples/blog` 폴더를
다른 터미널에서 열어 실행한다.

```sh
pnpm exec monti admin create --email you@example.com
```

개발 서버는 DB의 표를 `monti.schema.ts`에 맞춘다. 관리자의 설정에서 고친 구조는 `monti.schema.ts`에, 사이트 이름은
`monti.config.ts`에 써진다. `http://localhost:3000/admin`에서 로그인해 글을 작성하고 발행한다.

`pnpm dev`와 운영 사이트는 서로 다른 DB를 쓴다. `pnpm dev`는 표를 바로 바꾸므로, 같은 변경의 마이그레이션이 그 DB에서는 실패한다.
구조를 바꾼 뒤에는 `pnpm db:generate <이름>`을 실행하고, `migrations/`에 생긴 파일을 커밋하고, 운영하는 곳에서
`pnpm db:migrate`를 실행한다.

## 초안 미리보기

관리자의 편집기에서 `미리보기`를 누른다. 초안을 저장하고 그 글의 페이지를 새 탭에서 연다. 그때부터 사이트가 나에게만 초안을 보여 주고,
아래에 미리보기를 끝내는 막대가 뜬다. 컬렉션마다 페이지가 어디 있는지는 `monti.config.ts`의 `preview`가 정한다. 카테고리는 목록의 옆
패널에서 열리고 거기에는 미리보기 단추가 없으므로, `/admin/api/preview?path=/categories/<slug>`를 연다. 방문자는 그대로 발행된 것을 본다. 발행하면 저장해 둔 페이지가 새로 그려진다.

## 어디에 무엇이 있나

| 파일 | 하는 일 |
|---|---|
| `monti.schema.ts` | 사이트의 구조: 언어(첫 번째가 원문)와 컬렉션. 값만 있다. 관리자가 이 파일을 고쳐 쓴다 |
| `monti.config.ts` | 사이트가 Monti를 돌리는 법: 이름, 미디어 저장소, 미리보기 주소, 플러그인(발행 이력, 내보내기와 가져오기). 플러그인의 관리자 화면도 여기서 이어진다 |
| `next.config.ts` | `withMonti`가 플러그인의 관리자 화면과 스타일을 `.monti/`에 이어 둔다(생성 파일이라 커밋하지 않는다) |
| `migrations/` | 운영 사이트에서 컬렉션의 표를 만드는 SQL |
| `instrumentation.ts` | 개발 서버가 뜰 때 개발 DB의 표를 맞춘다 |
| `lib/monti.ts`, `lib/db.ts` | 관리자 API와 페이지가 함께 쓰는 Monti와 DB 연결. 발행하면 페이지를 새로 고친다 |
| `lib/files/` | 로컬 폴더 저장소: 받는 파일의 종류, 서명된 업로드 주소, 읽기와 쓰기 |
| `app/media/[key]/route.ts` | 미디어 파일을 내주고, 서명된 주소로 온 파일을 받는다 |
| `app/admin/` | 관리자(`/admin/…` 주소는 모두 `[[...path]]/`가 받는다)와 그 스타일(Tailwind CSS v4), API(`api/[...path]/`) |
| `app/(site)/…`, `app/[locale]/…` | 사이트의 페이지: 한국어와 번역 |
| `site/content.ts` | 페이지가 Monti에서 읽는 것: 발행본, 미리보기에서는 초안 |
| `site/pages.tsx`, `site/frame.tsx` | 페이지가 그리는 것과 그 바깥의 문서 |
| `site/paths.ts` | 글과 언어의 주소. `monti.config.ts`가 Next.js 밖에서도 읽으므로 `next`에서 아무것도 가져오지 않는다 |
| `site/locales.ts`, `site/words.ts` | 주소의 언어와 언어 전환 링크, 사이트가 쓰는 언어별 글 |
| `app/site.css` | 사이트의 모양. 관리자에 걸리지 않게 모두 `.site` 아래에 있다 |

## 플러그인 더하기

설치하고 `monti.config.ts`의 `plugins`에 넣은 뒤 `pnpm dev`를 다시 띄운다. 관리자 화면과 스타일이 함께 붙고 `app/admin/`은 고치지 않는다.
`pnpm exec monti prepare`는 Next.js를 띄우지 않고 같은 `.monti/admin-plugins.ts`와 `.monti/admin.css`를 만들고, 찾은 것을 출력한다.

## 미디어 파일

파일은 `.monti/files`에 있다. JPEG, PNG, WebP, GIF, AVIF, PDF, ZIP, 일반 텍스트, CSV를 10 MiB까지 받는다. 관리자는 `MONTI_SECRET`으로
서명된 업로드 주소를 받는다. 주소 하나로 정해진 형식과 크기의 파일 하나를 10분 안에 한 번만 올릴 수 있다. 저장된 파일은 덮어쓰지
못하고, 지운 파일은 같은 주소로 다시 올리지 못한다. 이미지는 페이지에 보이고 나머지는 내려받게 한다. SVG와 HTML은 사이트에서
스크립트를 실행할 수 있어 받지 않는다.

`pnpm files:clean`은 더는 쓰지 않는 파일을 지운다. 주기적으로 실행한다. 디스크가 남지 않는 호스트나 서버가 여럿인 곳에서는
`monti.config.ts`에서 [`@monti-cms/storage-s3`](../../packages/storage-s3)로 바꾼다.

사이트를 백업하려면 DB 백업(`pg_dump`)과 미디어 폴더 복사를 함께 한다. 하나만으로는 되살릴 수 없다.

`pnpm exec monti data export`는 콘텐츠를 JSON으로 쓴다. 미디어는 정보만 담겨, 이 JSON과 폴더를 함께 옮겨도 `data import`는 미디어를 등록하지
않고 글에서 그 미디어를 뺀다. 파일까지 옮기는 [`@monti-cms/transfer`](../../packages/transfer)의 `exportTo`와 `importFrom`은 미디어와
업로드의 주소가 `http://`나 `https://`로 시작해야 한다. 이 저장소는 `/media/…`처럼 사이트 안의 주소를 주므로 쓸 수 없다.

## 설정

| 변수 | 하는 일 |
|---|---|
| `DATABASE_URL` | PostgreSQL 주소. 꼭 있어야 한다 |
| `MONTI_SECRET` | 32자 이상. 업로드 주소에 서명하고 저장된 키를 암호화한다. 없어도 사이트는 돌지만 파일을 올릴 수 없다 |
| `SITE_URL` | 사이트의 웹 주소. 페이지가 전체 주소로 적는 것이 이 주소로 시작한다. `https`면 로그인 쿠키를 https로만 보낸다 |
| `MONTI_FILES` | 미디어 파일을 두는 폴더. 없으면 `.monti/files`다 |
| `MONTI_STORAGE=off` | 저장소 없이 돌린다. 페이지는 미디어 없이 그려진다 |
