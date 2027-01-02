-- শুধু আগে পুরোনো supabase.sql চালিয়ে থাকলে এটা একবার Run করুন
alter table orders add column if not exists customer text not null default '';
alter table orders add column if not exists phone text not null default '';
do $$ begin
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='tbl') then
    alter table orders alter column tbl drop not null;
  end if;
end $$;
drop function if exists place_order(int,jsonb,text);
drop function if exists place_order(int,jsonb,text,text);
alter table orders add column if not exists cost int not null default 0;
create table if not exists item_costs(menu_id bigint primary key references menu on delete cascade,cost int not null default 0 check(cost>=0));
alter table item_costs enable row level security;
drop policy if exists staff_costs on item_costs;
create policy staff_costs on item_costs for all to authenticated using(is_staff()) with check(is_staff());
grant select,insert,update,delete on item_costs to authenticated;
create or replace function place_order(p_items jsonb,p_note text,p_name text,p_phone text default '') returns json language plpgsql security definer set search_path=public as $$
declare v_items jsonb:='[]'; v_total int:=0; v_cost int:=0; v_c int; v_no int; v_id uuid; r record; m menu;
begin
  if coalesce(trim(p_name),'')='' then raise exception 'নাম দিতে হবে'; end if;
  if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'ভুল অর্ডার'; end if;
  perform pg_advisory_xact_lock(1001);
  if (select count(*) from orders where status='new')>=20 then raise exception 'একটু পরে আবার চেষ্টা করুন'; end if;
  for r in select * from jsonb_to_recordset(p_items) as x(id bigint,qty int) loop
    select * into m from menu where id=r.id and active and price>0;
    if not found or r.qty is null or r.qty not between 1 and 20 then raise exception 'খাবারটি এখন পাওয়া যাচ্ছে না'; end if;
    v_c:=coalesce((select cost from item_costs where menu_id=m.id),0);
    v_cost:=v_cost+v_c*r.qty;
    v_items:=v_items||jsonb_build_object('name',m.name,'qty',r.qty,'price',m.price,'cost',v_c);
    v_total:=v_total+m.price*r.qty;
  end loop;
  select coalesce(max(no),0)+1 into v_no from orders where (created_at at time zone 'Asia/Dhaka')::date=(now() at time zone 'Asia/Dhaka')::date;
  insert into orders(no,items,note,total,cost,customer,phone) values(v_no,v_items,left(coalesce(p_note,''),200),v_total,v_cost,left(trim(p_name),40),left(coalesce(p_phone,''),20)) returning id into v_id;
  return json_build_object('id',v_id,'no',v_no);
end $$;
grant execute on function place_order(jsonb,text,text,text) to anon,authenticated;
alter table menu add column if not exists image text;
insert into storage.buckets(id,name,public) values('food','food',true) on conflict(id) do nothing;
drop policy if exists food_upload on storage.objects;
create policy food_upload on storage.objects for insert to authenticated with check(bucket_id='food' and public.is_staff());

alter table orders add column if not exists table_no text not null default '';
alter table menu add column if not exists info text not null default '';
alter table menu add column if not exists old_price int not null default 0;
create table if not exists push_subs(endpoint text primary key,sub jsonb not null);
alter table push_subs enable row level security;
drop policy if exists staff_push on push_subs;
create policy staff_push on push_subs for all to authenticated using(is_staff()) with check(is_staff());
grant select,insert,update,delete on push_subs to authenticated;
grant select,delete on push_subs to service_role;
drop function if exists place_order(jsonb,text,text,text);
create or replace function place_order(p_items jsonb,p_note text,p_name text,p_phone text default '',p_table text default '') returns json language plpgsql security definer set search_path=public as $$
declare v_items jsonb:='[]'; v_total int:=0; v_cost int:=0; v_c int; v_no int; v_id uuid; r record; m menu;
begin
  if coalesce(trim(p_name),'')='' then raise exception 'নাম দিতে হবে'; end if;
  if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'ভুল অর্ডার'; end if;
  perform pg_advisory_xact_lock(1001);
  if (select count(*) from orders where status='new')>=20 then raise exception 'একটু পরে আবার চেষ্টা করুন'; end if;
  for r in select * from jsonb_to_recordset(p_items) as x(id bigint,qty int) loop
    select * into m from menu where id=r.id and active and price>0;
    if not found or r.qty is null or r.qty not between 1 and 20 then raise exception 'খাবারটি এখন পাওয়া যাচ্ছে না'; end if;
    v_c:=coalesce((select cost from item_costs where menu_id=m.id),0);
    v_cost:=v_cost+v_c*r.qty;
    v_items:=v_items||jsonb_build_object('name',m.name,'qty',r.qty,'price',m.price,'cost',v_c);
    v_total:=v_total+m.price*r.qty;
  end loop;
  select coalesce(max(no),0)+1 into v_no from orders where (created_at at time zone 'Asia/Dhaka')::date=(now() at time zone 'Asia/Dhaka')::date;
  insert into orders(no,items,note,total,cost,customer,phone,table_no) values(v_no,v_items,left(coalesce(p_note,''),200),v_total,v_cost,left(trim(p_name),40),left(coalesce(p_phone,''),20),left(coalesce(p_table,''),10)) returning id into v_id;
  return json_build_object('id',v_id,'no',v_no);
end $$;
grant execute on function place_order(jsonb,text,text,text,text) to anon,authenticated;

create table if not exists daily_code(day date primary key,code text not null check(code ~ '^[0-9]{4}$'));
alter table daily_code enable row level security;
drop policy if exists staff_code on daily_code;
create policy staff_code on daily_code for all to authenticated using(is_staff()) with check(is_staff());
grant select,insert,update on daily_code to authenticated;
create or replace function today_code() returns text language plpgsql security definer set search_path=public as $$
declare d date:=(now() at time zone 'Asia/Dhaka')::date;
begin
  if not is_staff() then raise exception 'অনুমতি নেই'; end if;
  insert into daily_code values(d,lpad(floor(random()*10000)::int::text,4,'0')) on conflict do nothing;
  return (select code from daily_code where day=d);
end $$;
grant execute on function today_code() to authenticated;
drop function if exists place_order(jsonb,text,text,text,text);
create or replace function place_order(p_items jsonb,p_note text,p_name text,p_phone text default '',p_table text default '',p_code text default '') returns json language plpgsql security definer set search_path=public as $$
declare v_items jsonb:='[]'; v_total int:=0; v_cost int:=0; v_c int; v_no int; v_id uuid; r record; m menu;
begin
  if not coalesce(is_staff(),false) then
    if coalesce(p_phone,'') !~ '^01[3-9][0-9]{8}$' then raise exception 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন'; end if;
    if not exists(select 1 from daily_code where day=(now() at time zone 'Asia/Dhaka')::date and code=p_code) then raise exception 'আজকের কোড ভুল'; end if;
  end if;
  if coalesce(trim(p_name),'')='' then raise exception 'নাম দিতে হবে'; end if;
  if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'ভুল অর্ডার'; end if;
  perform pg_advisory_xact_lock(1001);
  if (select count(*) from orders where status='new')>=20 then raise exception 'একটু পরে আবার চেষ্টা করুন'; end if;
  for r in select * from jsonb_to_recordset(p_items) as x(id bigint,qty int) loop
    select * into m from menu where id=r.id and active and price>0;
    if not found or r.qty is null or r.qty not between 1 and 20 then raise exception 'খাবারটি এখন পাওয়া যাচ্ছে না'; end if;
    v_c:=coalesce((select cost from item_costs where menu_id=m.id),0);
    v_cost:=v_cost+v_c*r.qty;
    v_items:=v_items||jsonb_build_object('name',m.name,'qty',r.qty,'price',m.price,'cost',v_c);
    v_total:=v_total+m.price*r.qty;
  end loop;
  select coalesce(max(no),0)+1 into v_no from orders where (created_at at time zone 'Asia/Dhaka')::date=(now() at time zone 'Asia/Dhaka')::date;
  insert into orders(no,items,note,total,cost,customer,phone,table_no) values(v_no,v_items,left(coalesce(p_note,''),200),v_total,v_cost,left(trim(p_name),40),left(coalesce(p_phone,''),20),left(coalesce(p_table,''),10)) returning id into v_id;
  return json_build_object('id',v_id,'no',v_no);
end $$;
grant execute on function place_order(jsonb,text,text,text,text,text) to anon,authenticated;

create table if not exists app_settings(id int primary key default 1 check(id=1),need_code boolean not null default true);
insert into app_settings(id) values(1) on conflict do nothing;
alter table app_settings enable row level security;
drop policy if exists see_settings on app_settings;
create policy see_settings on app_settings for select using(true);
drop policy if exists staff_settings on app_settings;
create policy staff_settings on app_settings for update to authenticated using(is_staff()) with check(is_staff());
grant select on app_settings to anon,authenticated;
grant update on app_settings to authenticated;
drop policy if exists see_menu on menu;
create policy see_menu on menu for select using(true);
do $p$ declare d text; begin
  d:=pg_get_functiondef('place_order(jsonb,text,text,text,text,text)'::regprocedure);
  if position('app_settings' in d)=0 then
    execute replace(d,'if not exists(select 1 from daily_code','if (select need_code from app_settings) and not exists(select 1 from daily_code');
  end if;
end $p$;
