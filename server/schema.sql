-- The house's books. Nothing in here can be reached from outside except through the functions below,
-- and those only answer to somebody who has the house key (its hash is in house.config).
create schema if not exists house;
create table house.config (k text primary key, v text not null);
create table house.players (
  id uuid primary key, code_hash text not null unique, name text not null default '', net text not null,
  balance bigint not null default 0 check (balance >= 0), gift bigint not null default 0,
  address text unique, last_sig text, adult_at timestamptz,
  day date not null default (now() at time zone 'utc')::date, day_net bigint not null default 0,
  day_limit bigint not null default 0, next_limit bigint, next_limit_at timestamptz, break_until timestamptz,
  created_at timestamptz not null default now(), seen_at timestamptz not null default now());
-- every change of a balance, for ever. (kind, ref) is unique, so nothing is ever paid twice.
create table house.ledger (
  id bigint generated always as identity primary key, player uuid not null references house.players, kind text not null, ref text not null,
  amount bigint not null, balance_after bigint not null, at timestamptz not null default now(), unique (kind, ref));
create index on house.ledger (player, id desc);
create table house.bets (
  id uuid primary key, player uuid not null references house.players, coin text not null, stake bigint not null check (stake > 0), x numeric not null check (x between 1 and 200),
  legs int not null, info jsonb not null, state text not null default 'open' check (state in ('open','won','lost','cashed','void')),
  pay bigint not null default 0 check (pay >= 0), at timestamptz not null default now(), done_at timestamptz);
create index on house.bets (player, at desc); create index bets_open on house.bets (at) where state = 'open';
create table house.withdrawals (
  id uuid primary key, player uuid not null references house.players, amount bigint not null check (amount > 0), address text not null,
  state text not null default 'queued' check (state in ('review','queued','sending','sent','refused')), sig text, tx text, last_valid bigint, tries int not null default 0,
  at timestamptz not null default now(), touched_at timestamptz not null default now(), decided_at timestamptz);
create index on house.withdrawals (player, at desc); create index wd_open on house.withdrawals (touched_at) where state in ('queued','sending');
alter table house.config enable row level security; alter table house.players enable row level security; alter table house.ledger enable row level security;
alter table house.bets enable row level security; alter table house.withdrawals enable row level security;
revoke all on schema house from public, anon, authenticated; revoke all on all tables in schema house from public, anon, authenticated;

create function house.guard(key text) returns void language plpgsql stable set search_path = '' as $$
begin if key is null or encode(sha256(convert_to(key, 'utf8')), 'hex') is distinct from (select v from house.config where k = 'key') then raise exception 'no'; end if; end $$;

create function house.move(p uuid, kind_ text, ref_ text, amount_ bigint) returns bigint language plpgsql set search_path = '' as $$
declare b bigint; begin
  update house.players set balance = balance + amount_ where id = p returning balance into b;
  insert into house.ledger (player, kind, ref, amount, balance_after) values (p, kind_, ref_, amount_, b); return b;
end $$;

create function house.show(p uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'net', net, 'bal', balance, 'gift', gift, 'free', greatest(0, balance - gift), 'address', address, 'last_sig', last_sig, 'adult', adult_at is not null,
    'limit', day_limit, 'next_limit', next_limit, 'break_until', extract(epoch from break_until), 'down', case when day = (now() at time zone 'utc')::date then -day_net else 0 end,
    'v', coalesce((select max(id) from house.ledger l where l.player = p), 0),
    'moves', coalesce((select jsonb_agg(m order by m->>'at' desc) from (
      select jsonb_build_object('kind', 'in', 'n', amount, 'at', extract(epoch from at), 'to', ref, 'state', 'done') m from (select * from house.ledger where player = p and kind = 'deposit' order by id desc limit 8) a
      union all select jsonb_build_object('kind', 'out', 'n', amount, 'at', extract(epoch from at), 'to', address, 'state', state, 'sig', sig) from (select * from house.withdrawals where player = p order by at desc limit 8) b) q), '[]'::jsonb))
  from house.players where id = p $$;

create function public.h_join(key text, code text, id_ uuid, name_ text, net_ text, gift_ bigint, make boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p uuid; begin
  perform house.guard(key); select id into p from house.players where code_hash = code and net = net_;
  if p is null then
    if not make then return null; end if;
    insert into house.players (id, code_hash, name, net, gift) values (id_, code, left(name_, 18), net_, gift_) returning id into p;
    if gift_ > 0 then perform house.move(p, 'gift', p::text, gift_); end if;
  end if;
  update house.players set seen_at = now(), day_net = case when day = (now() at time zone 'utc')::date then day_net else 0 end, day = (now() at time zone 'utc')::date,
    day_limit = case when next_limit_at <= now() then next_limit else day_limit end, next_limit = case when next_limit_at <= now() then null else next_limit end, next_limit_at = case when next_limit_at <= now() then null else next_limit_at end where id = p;
  return house.show(p);
end $$;

create function public.h_me(key text, p uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ begin perform house.guard(key); return house.show(p); end $$;

create function public.h_set(key text, p uuid, what jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n bigint; begin
  perform house.guard(key);
  if what ? 'address' then update house.players set address = coalesce(address, what->>'address') where id = p; end if;
  if what ? 'last_sig' then update house.players set last_sig = what->>'last_sig' where id = p; end if;
  if what ? 'name' then update house.players set name = left(what->>'name', 18) where id = p; end if;
  if what ? 'adult' then update house.players set adult_at = coalesce(adult_at, now()) where id = p; end if;
  if what ? 'break_hours' then update house.players set break_until = greatest(coalesce(break_until, now()), now() + make_interval(hours => least(8760, (what->>'break_hours')::int))) where id = p; end if;
  if what ? 'limit' then n := greatest(0, (what->>'limit')::bigint);
    -- stricter counts right away, looser only after a day
    update house.players set next_limit = case when n > 0 and (day_limit = 0 or n <= day_limit) then null when n = day_limit then null else n end,
      next_limit_at = case when n > 0 and (day_limit = 0 or n <= day_limit) or n = day_limit then null else now() + interval '24 hours' end,
      day_limit = case when n > 0 and (day_limit = 0 or n <= day_limit) then n else day_limit end where id = p; end if;
  return house.show(p);
end $$;

create function public.h_bet(key text, p uuid, bet uuid, coin_ text, stake_ bigint, x_ numeric, legs_ int, info_ jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r house.players; today date := (now() at time zone 'utc')::date; begin
  perform house.guard(key); select * into r from house.players where id = p for update;
  if r.id is null then return '{"no":"who are you?"}'; end if;
  if r.balance < stake_ then return '{"no":"not enough left for that"}'; end if;
  if r.break_until > now() then return '{"no":"you’re on a break"}'; end if;
  if r.day <> today then update house.players set day = today, day_net = 0 where id = p; r.day_net := 0; end if;
  if r.day_limit > 0 and r.day_net - stake_ < -r.day_limit then return '{"no":"that would pass your limit for today"}'; end if;
  insert into house.bets (id, player, coin, stake, x, legs, info) values (bet, p, coin_, stake_, x_, legs_, info_);
  update house.players set day_net = day_net - stake_ where id = p;
  return jsonb_build_object('bal', house.move(p, 'bet', bet::text, -stake_), 'v', (select max(id) from house.ledger where player = p));
end $$;

create function public.h_end(key text, bet uuid, state_ text, pay_ bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b house.bets; n bigint; begin
  perform house.guard(key); select * into b from house.bets where id = bet for update;
  if b.id is null then return '{"no":"no such bet"}'; end if;
  if b.state = 'open' then
    n := case state_ when 'lost' then 0 when 'void' then b.stake else pay_ end;
    if n > floor(b.stake * b.x) + 1 and state_ <> 'void' then raise exception 'pays too much'; end if;
    perform 1 from house.players where id = b.player for update;
    update house.bets set state = state_, pay = n, done_at = now() where id = bet;
    if n > 0 then perform house.move(b.player, state_, bet::text, n); update house.players set day_net = day_net + n where id = b.player; end if;
  end if;
  return (select jsonb_build_object('bal', balance, 'v', (select max(id) from house.ledger where player = b.player)) from house.players where id = b.player);
end $$;

-- a server that died can't finish its bets: those stakes go back
create function public.h_stale(key text) returns int language plpgsql security definer set search_path = '' as $$
declare i uuid; n int := 0; begin perform house.guard(key);
  for i in select id from house.bets where state = 'open' and at < now() - interval '4 minutes' limit 200 loop perform public.h_end(key, i, 'void', 0); n := n + 1; end loop; return n; end $$;

create function public.h_deposit(key text, p uuid, sig text, amount bigint) returns boolean language plpgsql security definer set search_path = '' as $$
begin perform house.guard(key); if amount <= 0 then return false; end if; perform 1 from house.players where id = p for update;
  if exists (select 1 from house.ledger where kind = 'deposit' and ref = sig) then return false; end if;
  perform house.move(p, 'deposit', sig, amount); return true; end $$;

create function public.h_take(key text, p uuid, id_ uuid, amount_ bigint, to_ text, day_max bigint, review_over bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r house.players; gone bigint; begin
  perform house.guard(key); select * into r from house.players where id = p for update;
  if exists (select 1 from house.withdrawals where id = id_) then return house.show(p); end if;
  if r.id is null or amount_ <= 0 or amount_ > r.balance then return '{"no":"you don’t have that much"}'; end if;
  if amount_ > r.balance - r.gift then return '{"no":"the welcome SOL is for playing, only what’s above it can leave"}'; end if;
  gone := coalesce((select sum(amount) from house.withdrawals where player = p and state <> 'refused' and at > now() - interval '24 hours'), 0) + amount_;
  if gone > day_max then return '{"no":"that’s more than can leave in one day"}'; end if;
  perform house.move(p, 'withdraw', id_::text, -amount_);
  insert into house.withdrawals (id, player, amount, address, state) values (id_, p, amount_, to_, case when gone > review_over then 'review' else 'queued' end);
  return house.show(p);
end $$;

-- one worker at a time holds a withdrawal, for 20 seconds
create function public.h_out_next(key text, net_ text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare w house.withdrawals; begin perform house.guard(key);
  select o.* into w from house.withdrawals o join house.players q on q.id = o.player where q.net = net_ and o.state in ('queued','sending') and (o.touched_at < now() - interval '20 seconds' or (o.state = 'queued' and o.tries = 0)) order by o.at limit 1 for update of o skip locked;
  if w.id is null then return null; end if; update house.withdrawals set touched_at = now(), tries = tries + 1 where id = w.id; return to_jsonb(w);
end $$;
create function public.h_out_mark(key text, id_ uuid, from_ text, to_state text, sig_ text, tx_ text, valid bigint) returns boolean language plpgsql security definer set search_path = '' as $$
declare w house.withdrawals; begin perform house.guard(key);
  select * into w from house.withdrawals where id = id_ for update;
  if w.id is null or w.state <> from_ or w.state in ('sent','refused') then return false; end if;
  if w.state = 'sending' and w.sig is distinct from sig_ and to_state <> 'queued' then return false; end if;
  update house.withdrawals set state = to_state, sig = sig_, tx = tx_, last_valid = valid, touched_at = now() where id = id_;
  if to_state = 'refused' then perform 1 from house.players where id = w.player for update; perform house.move(w.player, 'withdraw_back', id_::text, w.amount); end if;
  return true; end $$;

create function public.h_reviews(key text, net_ text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin perform house.guard(key); return coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'state', w.state, 'amount', w.amount, 'to', w.address, 'at', extract(epoch from w.at), 'decided', extract(epoch from w.decided_at), 'sig', w.sig, 'tries', w.tries,
  'name', q.name, 'player', q.id, 'joined', extract(epoch from q.created_at), 'bal', q.balance,
  'added', (select coalesce(sum(amount), 0) from house.ledger where player = q.id and kind = 'deposit'),
  'taken', (select coalesce(sum(amount), 0) from house.withdrawals where player = q.id and state = 'sent'),
  'bets', (select count(*) from house.bets where player = q.id and state in ('won','lost','cashed')),
  'staked', (select coalesce(sum(stake), 0) from house.bets where player = q.id and state in ('won','lost','cashed')),
  'paid', (select coalesce(sum(pay), 0) from house.bets where player = q.id and state in ('won','lost','cashed')),
  'others', (select count(distinct o.player) from house.withdrawals o where o.address = w.address and o.player <> q.id)) order by w.at desc)
  from (select o.* from house.withdrawals o join house.players p on p.id = o.player where p.net = net_ and o.state in ('review','queued','sending')
    union all (select o.* from house.withdrawals o join house.players p on p.id = o.player where p.net = net_ and o.state in ('sent','refused') order by o.touched_at desc limit 40)) w
  join house.players q on q.id = w.player), '[]'::jsonb); end $$;

/* a person says yes or no, once */
create function public.h_decide(key text, net_ text, id_ uuid, yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare w house.withdrawals; begin perform house.guard(key);
  select o.* into w from house.withdrawals o join house.players p on p.id = o.player where o.id = id_ and p.net = net_ for update of o;
  if w.id is null or w.state <> 'review' or yes is null then return false; end if;
  update house.withdrawals set state = case when yes then 'queued' else 'refused' end, decided_at = now(), touched_at = now() where id = id_;
  if not yes then perform 1 from house.players where id = w.player for update; perform house.move(w.player, 'withdraw_back', id_::text, w.amount); end if;
  return true; end $$;

create function public.h_books(key text, net_ text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin perform house.guard(key); return (select jsonb_build_object(
  'players', count(*), 'owed', coalesce(sum(greatest(0, balance - gift)), 0), 'balances', coalesce(sum(balance), 0),
  'off', (select count(*) from house.players p where p.net = net_ and p.balance <> coalesce((select sum(amount) from house.ledger l where l.player = p.id), 0)),
  'risk', (select coalesce(sum(floor(b.stake * b.x)), 0) from house.bets b join house.players p on p.id = b.player where p.net = net_ and b.state = 'open'),
  'leaving', (select coalesce(sum(w.amount), 0) from house.withdrawals w join house.players p on p.id = w.player where p.net = net_ and w.state in ('review','queued','sending')),
  'staked', (select coalesce(sum(b.stake), 0) from house.bets b join house.players p on p.id = b.player where p.net = net_ and b.state in ('won','lost','cashed')),
  'paid', (select coalesce(sum(b.pay), 0) from house.bets b join house.players p on p.id = b.player where p.net = net_ and b.state in ('won','lost','cashed')))
  from house.players where net = net_); end $$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'h\_%' loop
    execute format('revoke all on function %s from public, authenticated', f); execute format('grant execute on function %s to anon', f); end loop;
end $$;
revoke all on all functions in schema house from public, anon, authenticated;
