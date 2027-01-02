-- 구버전 planner에서 생성한 기존 0001 프로젝트 SQL.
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
create table "catalog$monti_scope$" (
		id uuid primary key,
		source_locale text not null,
		folder_id uuid references folders(id),
		trashed_at timestamptz
	);
comment on table "catalog$monti_scope$" is 'monti:collection';
create table "catalog$monti_scope$_data" (
		entry_id uuid not null references "catalog$monti_scope$"(id) on delete cascade,
		locale text not null,
		status text not null,
		slug text,
		published_at timestamptz,
		created_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		updated_at timestamptz(3) not null default date_trunc('milliseconds', now()),
		translation_seen jsonb not null default '{}'::jsonb,
		primary key (entry_id, locale, status)
	);
create table "catalog$monti_scope$_rels" (
		entry_id uuid not null,
		locale text not null,
		status text not null,
		path text not null,
		position integer not null,
		primary key (entry_id, locale, status, path, position),
		foreign key (entry_id, locale, status)
			references "catalog$monti_scope$_data"(entry_id, locale, status) on delete cascade
	);
alter table "posts_data" add column "body" jsonb;
alter table "posts_data" add column "title" text;
alter table "posts_data" add column "obsolete" text;
alter table "posts_data" add column "version" text;
alter table "posts_data" add column "revision" text;
alter table "posts_data" add column "schema_epoch" text;
alter table "posts_data" add column "layout" text;
alter table "posts_data" add column "layout__one__version" text;
alter table "posts_data" add column "layout__one__revision" text;
alter table "posts_data" add column "layout__one__schema_epoch" text;
alter table "posts_rels" add column "media_id" uuid references "media"(id) on delete cascade;
alter table "posts_rels" add column "notes_id" uuid references "notes"(id) on delete cascade;
alter table "notes_data" add column "title" text;
alter table "notes_rels" add column "media_id" uuid references "media"(id) on delete cascade;
alter table "catalog$monti_scope$_data" add column "title" text;
alter table "catalog$monti_scope$_rels" add column "media_id" uuid references "media"(id) on delete cascade;
