select pg_advisory_xact_lock(hashtextextended('monti:schema', 0));

do E'begin
		if exists (select 1 from unnest(array[E''__monti_collection_versions'', E''__monti_revision_seq'', E''post'', E''post_data'', E''post_rels'', E''memo'', E''memo_data'', E''memo_rels'', E''category'', E''category_data'', E''category_rels'']::text[]) as expected(name)
			where to_regclass(format(''%I.%I'',current_schema(),expected.name)) is null)
		then raise exception ''현재 스키마에 필요한 버전 저장 구조 또는 컬렉션 테이블이 없다''; end if;

	end;';

lock table "category_data" in access exclusive mode;

lock table "memo_data" in access exclusive mode;

lock table "post_data" in access exclusive mode;

do E'declare
		scope text := current_schema();
		target text := format(''%I.%I'', scope, E''post_data'');
		seq_name text := format(''%I.%I'', scope, E''__monti_revision_seq'');
		target_oid regclass := to_regclass(target);
		seq_oid regclass := to_regclass(seq_name);
		rev_att pg_attribute%rowtype;
		marker_att pg_attribute%rowtype;
	begin
		if target_oid is null or seq_oid is null or not exists
			(select 1 from pg_class where oid=target_oid and relkind=''r'') or not exists
			(select 1 from pg_class where oid=seq_oid and relkind=''S'') then
			raise exception ''현재 스키마의 예약 버전 저장 구조가 없다'';
		end if;
		select * into rev_att from pg_attribute where attrelid=target_oid and attname=E''__monti_revision'' and not attisdropped;
		select * into marker_att from pg_attribute where attrelid=target_oid and attname=E''__monti_published_from_revision'' and not attisdropped;
		if rev_att.attnum is null and marker_att.attnum is null then
			execute format(''alter table %s add column "__monti_revision" bigint not null default nextval(%L::regclass),
				add column "__monti_published_from_revision" bigint'', target, seq_name);
			execute format(''update %s p set "__monti_published_from_revision"=d."__monti_revision"
				from %s d where p.entry_id=d.entry_id and p.locale=d.locale and p.status=''''published''''
				and d.status=''''draft'''' and d.updated_at<=p.updated_at'', target,target);
		elsif rev_att.attnum is null or marker_att.attnum is null
			or rev_att.atttypid<>''bigint''::regtype or marker_att.atttypid<>''bigint''::regtype
			or not rev_att.attnotnull or marker_att.attnotnull or not rev_att.atthasdef or marker_att.atthasdef
			or not exists (select 1 from pg_attrdef def join pg_depend dep on dep.objid=def.oid and dep.classid=''pg_attrdef''::regclass
				where def.adrelid=target_oid and def.adnum=rev_att.attnum and dep.refobjid=seq_oid and dep.refclassid=''pg_class''::regclass) then
			raise exception ''예약된 사본 버전 열이 충돌한다'';
		end if;
	end;';

do E'declare
		scope text := current_schema();
		target text := format(''%I.%I'', scope, E''memo_data'');
		seq_name text := format(''%I.%I'', scope, E''__monti_revision_seq'');
		target_oid regclass := to_regclass(target);
		seq_oid regclass := to_regclass(seq_name);
		rev_att pg_attribute%rowtype;
		marker_att pg_attribute%rowtype;
	begin
		if target_oid is null or seq_oid is null or not exists
			(select 1 from pg_class where oid=target_oid and relkind=''r'') or not exists
			(select 1 from pg_class where oid=seq_oid and relkind=''S'') then
			raise exception ''현재 스키마의 예약 버전 저장 구조가 없다'';
		end if;
		select * into rev_att from pg_attribute where attrelid=target_oid and attname=E''__monti_revision'' and not attisdropped;
		select * into marker_att from pg_attribute where attrelid=target_oid and attname=E''__monti_published_from_revision'' and not attisdropped;
		if rev_att.attnum is null and marker_att.attnum is null then
			execute format(''alter table %s add column "__monti_revision" bigint not null default nextval(%L::regclass),
				add column "__monti_published_from_revision" bigint'', target, seq_name);
			execute format(''update %s p set "__monti_published_from_revision"=d."__monti_revision"
				from %s d where p.entry_id=d.entry_id and p.locale=d.locale and p.status=''''published''''
				and d.status=''''draft'''' and d.updated_at<=p.updated_at'', target,target);
		elsif rev_att.attnum is null or marker_att.attnum is null
			or rev_att.atttypid<>''bigint''::regtype or marker_att.atttypid<>''bigint''::regtype
			or not rev_att.attnotnull or marker_att.attnotnull or not rev_att.atthasdef or marker_att.atthasdef
			or not exists (select 1 from pg_attrdef def join pg_depend dep on dep.objid=def.oid and dep.classid=''pg_attrdef''::regclass
				where def.adrelid=target_oid and def.adnum=rev_att.attnum and dep.refobjid=seq_oid and dep.refclassid=''pg_class''::regclass) then
			raise exception ''예약된 사본 버전 열이 충돌한다'';
		end if;
	end;';

do E'declare
		scope text := current_schema();
		target text := format(''%I.%I'', scope, E''category_data'');
		seq_name text := format(''%I.%I'', scope, E''__monti_revision_seq'');
		target_oid regclass := to_regclass(target);
		seq_oid regclass := to_regclass(seq_name);
		rev_att pg_attribute%rowtype;
		marker_att pg_attribute%rowtype;
	begin
		if target_oid is null or seq_oid is null or not exists
			(select 1 from pg_class where oid=target_oid and relkind=''r'') or not exists
			(select 1 from pg_class where oid=seq_oid and relkind=''S'') then
			raise exception ''현재 스키마의 예약 버전 저장 구조가 없다'';
		end if;
		select * into rev_att from pg_attribute where attrelid=target_oid and attname=E''__monti_revision'' and not attisdropped;
		select * into marker_att from pg_attribute where attrelid=target_oid and attname=E''__monti_published_from_revision'' and not attisdropped;
		if rev_att.attnum is null and marker_att.attnum is null then
			execute format(''alter table %s add column "__monti_revision" bigint not null default nextval(%L::regclass),
				add column "__monti_published_from_revision" bigint'', target, seq_name);
			execute format(''update %s p set "__monti_published_from_revision"=d."__monti_revision"
				from %s d where p.entry_id=d.entry_id and p.locale=d.locale and p.status=''''published''''
				and d.status=''''draft'''' and d.updated_at<=p.updated_at'', target,target);
		elsif rev_att.attnum is null or marker_att.attnum is null
			or rev_att.atttypid<>''bigint''::regtype or marker_att.atttypid<>''bigint''::regtype
			or not rev_att.attnotnull or marker_att.attnotnull or not rev_att.atthasdef or marker_att.atthasdef
			or not exists (select 1 from pg_attrdef def join pg_depend dep on dep.objid=def.oid and dep.classid=''pg_attrdef''::regclass
				where def.adrelid=target_oid and def.adnum=rev_att.attnum and dep.refobjid=seq_oid and dep.refclassid=''pg_class''::regclass) then
			raise exception ''예약된 사본 버전 열이 충돌한다'';
		end if;
	end;';

insert into "__monti_collection_versions" (collection,epoch,semantic) values (E'post',nextval(format('%I.%I', current_schema(), E'__monti_revision_seq')::regclass),E'{"body":true,"fields":{"category":{"type":"relation","required":false,"many":false,"to":"category"},"cover":{"type":"media","required":false,"many":false},"summary":{"type":"text","required":false,"max":120},"title":{"type":"text","required":true}}}');

insert into "__monti_collection_versions" (collection,epoch,semantic) values (E'memo',nextval(format('%I.%I', current_schema(), E'__monti_revision_seq')::regclass),E'{"body":true,"fields":{"title":{"type":"text","required":true}}}');

insert into "__monti_collection_versions" (collection,epoch,semantic) values (E'category',nextval(format('%I.%I', current_schema(), E'__monti_revision_seq')::regclass),E'{"body":false,"fields":{"title":{"type":"text","required":true}}}');
