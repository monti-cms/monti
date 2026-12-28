# 예제 블로그

Next.js에 Monti를 붙인 온전한 CMS 사이트다. 글(`/posts/:slug`), 메모(`/notes/:slug`), 카테고리(`/categories/:slug`)가 있고, 한국어가
원문이며 영어와 일본어 번역이 있다(`/en/…`, `/ja/…`). 관리자는 `/admin`이다. Node.js 24와 PostgreSQL만 있으면 된다. 미디어 파일은 이
컴퓨터의 폴더에 둔다.

## 띄우기

개발 서버로:

```sh
createdb monti_blog
cp .env.example .env.local      # DATABASE_URL과 MONTI_SECRET(openssl rand -hex 32)
pnpm dev                        # http://localhost:3000, 관리자는 /admin
pnpm monti admin create --email you@example.com   # 하나뿐인 관리자 계정. 비밀번호를 묻는다
```

`pnpm dev`는 뜰 때 DB의 표를 `monti.schema.ts`에 맞춘다. 관리자의 설정에서 고친 구조는 `monti.schema.ts`에, 사이트 이름은
`monti.config.ts`에 써진다.

운영 사이트로, 따로 만든 DB에서:

```sh
pnpm db:migrate                 # migrations/*.sql로 표 만들기
pnpm monti admin create --email you@example.com
pnpm build                      # 첫 화면과 글 목록을 그리므로 DB가 있어야 한다
pnpm start
```

관리자는 사이트를 공개하기 전에 만든다. 관리자가 아직 없으면 API에 닿는 누구나 만들 수 있다. 운영 사이트에서는 구조가 잠긴다.

`pnpm dev`와 운영 사이트는 서로 다른 DB를 쓴다. `pnpm dev`는 표를 바로 바꾸므로, 같은 변경의 마이그레이션이 그 DB에서는 실패한다. 구조를
바꾼 뒤에는 `pnpm db:generate <이름>`을 실행하고, `migrations/`에 생긴 파일을 커밋하고, 운영하는 곳에서 `pnpm db:migrate`를 실행한다.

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
`pnpm monti prepare`는 Next.js를 띄우지 않고 같은 `.monti/admin-plugins.ts`와 `.monti/admin.css`를 만들고, 찾은 것을 출력한다.

## 미디어 파일

파일은 `.monti/files`에 있다. JPEG, PNG, WebP, GIF, AVIF, PDF, ZIP, 일반 텍스트, CSV를 10 MiB까지 받는다. 관리자는 `MONTI_SECRET`으로
서명된 업로드 주소를 받는다. 주소 하나로 정해진 형식과 크기의 파일 하나를 10분 안에 한 번만 올릴 수 있다. 저장된 파일은 덮어쓰지
못하고, 지운 파일은 같은 주소로 다시 올리지 못한다. 이미지는 페이지에 보이고 나머지는 내려받게 한다. SVG와 HTML은 사이트에서
스크립트를 실행할 수 있어 받지 않는다.

`pnpm files:clean`은 더는 쓰지 않는 파일을 지운다. 주기적으로 실행한다. 디스크가 남지 않는 호스트나 서버가 여럿인 곳에서는
`monti.config.ts`에서 [`@monti-cms/storage-s3`](../../packages/storage-s3)로 바꾼다.

사이트를 백업하려면 DB 백업(`pg_dump`)과 미디어 폴더 복사를 함께 한다. 하나만으로는 되살릴 수 없다.

`pnpm monti data export`는 콘텐츠를 JSON으로 쓴다. 미디어는 정보만 담겨, 이 JSON과 폴더를 함께 옮겨도 `data import`는 미디어를 등록하지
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
