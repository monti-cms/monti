-- 이전 구현에서 생성한 실제 구형 테이블 SQL. 기존 0001과 같은 물리 구조.
create table "topics" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);
comment on table "topics" is 'monti:collection';
create table "topics_data" (
		entry_id uuid not null references "topics"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);
create table "topics_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "topics_data"(entry_id, locale, status) on delete cascade
	);
create table "other" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);
comment on table "other" is 'monti:collection';
create table "other_data" (
		entry_id uuid not null references "other"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);
create table "other_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "other_data"(entry_id, locale, status) on delete cascade
	);
create table "notes" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);
comment on table "notes" is 'monti:collection';
create table "notes_data" (
		entry_id uuid not null references "notes"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);
create table "notes_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "notes_data"(entry_id, locale, status) on delete cascade
	);
create table "posts" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);
comment on table "posts" is 'monti:collection';
create table "posts_data" (
		entry_id uuid not null references "posts"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);
create table "posts_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "posts_data"(entry_id, locale, status) on delete cascade
	);
alter table "topics_data" add column "name" text;
alter table "topics_rels" add column "media_id" uuid references "media"(id) on delete cascade;
alter table "other_data" add column "name" text;
alter table "other_rels" add column "media_id" uuid references "media"(id) on delete cascade;
alter table "notes_data" add column "name" text;
alter table "notes_rels" add column "media_id" uuid references "media"(id) on delete cascade;
alter table "posts_data" add column "body" jsonb;
alter table "posts_data" add column "keep" text;
alter table "posts_data" add column "old" text;
alter table "posts_data" add column "flag" boolean;
alter table "posts_data" add column "choice" text;
alter table "posts_data" add column "single" uuid references "topics"(id) on delete set null;
alter table "posts_data" add column "cover" uuid references "media"(id) on delete set null;
alter table "posts_data" add column "layout" text;
alter table "posts_data" add column "layout__one__text" text;
alter table "posts_data" add column "layout__one__version" text;
alter table "posts_data" add column "layout__one__revision" text;
alter table "posts_data" add column "layout__one__schema_epoch" text;
alter table "posts_data" add column "layout__two__note" text;
alter table "posts_data" add column "version" text;
alter table "posts_data" add column "revision" text;
alter table "posts_data" add column "schema_epoch" text;
alter table "posts_rels" add column "media_id" uuid references "media"(id) on delete cascade;
alter table "posts_rels" add column "topics_id" uuid references "topics"(id) on delete cascade;
