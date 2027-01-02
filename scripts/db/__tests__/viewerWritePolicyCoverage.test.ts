// 閲覧者を読み取り専用にする restrictive ポリシーの付け忘れを検出する（実DBを使わない机上検証）。
//
// 対応する実装ファイルが無く、検証対象が supabase/migrations/*.sql そのものなので、
// feature 側ではなく scripts/db/__tests__/ に置いている（AGENTS.md R13）。
//
// 全マイグレーションのポリシー定義を適用順にたどり、authenticated が書ける permissive ポリシーごとに、
// current_user_can_edit() を条件にした restrictive ポリシーがあることを確かめる。
// 条件は決まった形との完全一致で判定する（`… or true` のような抜け道を通さないため）。
// 別の書き方が必要になったら、この判定に足す。
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// restrictive ポリシーを付けない書き込み。閲覧者にも書かせるか、別の条件で絞っているものだけを足す。
// 同じテーブルに後から足したポリシーまで対象外にしないよう、「テーブル コマンド ポリシー名」で書く。
// adminOnly を付けたものは、管理者に限定する条件が残っていることも確かめる。
const exceptions: Record<string, { reason: string; adminOnly?: true }> = {
  'profiles update profiles_update_own_profile': { reason: '自分の氏名・電話の更新は閲覧者にも許す' },
  'system_audit_logs insert system_audit_logs_insert_own_organization': {
    reason: 'レポート出力の記録は閲覧者にも許す',
  },
  'organizations update organizations_update_own': {
    reason: 'current_user_is_admin() で管理者に限定している', adminOnly: true,
  },
  'invites insert invites_insert_own_organization_admin': {
    reason: 'current_user_is_admin() で管理者に限定している', adminOnly: true,
  },
  'invites delete invites_delete_own_organization_admin': {
    reason: 'current_user_is_admin() で管理者に限定している', adminOnly: true,
  },
};

const commands = ['insert', 'update', 'delete'] as const;
type Command = (typeof commands)[number];

interface Policy {
  name: string;
  table: string;
  command: string;
  restrictive: boolean;
  roles: string[];
  using?: string;
  withCheck?: string;
}

const stripComments = (sql: string): string => sql.replace(
  /('(?:[^']|'')*'|"[^"]*")|--[^\n]*|\/\*[\s\S]*?\*\//g,
  (_match, quoted: string | undefined) => quoted ?? ' ',
);

const tableName = (raw: string): string => raw.replace(/"/g, '').replace(/^public\./i, '').toLowerCase();

// `using (…)` / `with check (…)` の括弧の中身を、対応する閉じ括弧まで取り出す
const clause = (statement: string, keyword: RegExp): string | undefined => {
  const match = keyword.exec(statement);
  if (!match) return undefined;
  const start = match.index + match[0].length;
  let depth = 1;
  for (let i = start; i < statement.length; i += 1) {
    if (statement[i] === '(') depth += 1;
    if (statement[i] === ')') depth -= 1;
    if (depth === 0) return statement.slice(start, i).trim().replace(/\( /g, '(').replace(/ \)/g, ')');
  }
  throw new Error(`括弧が閉じていません: ${statement}`);
};

const clauses = (statement: string) => ({
  roles: statement.match(/ to ([\w", ]+?)(?= using\b| with check\b| ?;)/i)?.[1]
    .split(',').map(role => role.trim().replace(/"/g, '').toLowerCase()),
  using: clause(statement, /\busing ?\( ?/i),
  withCheck: clause(statement, /\bwith check ?\( ?/i),
});

// マイグレーションを順に適用したあとに残るポリシー
const replay = (migrations: string[]): Policy[] => {
  const policies = new Map<string, Policy>();
  const sql = migrations.map(stripComments).join('\n').replace(/\s+/g, ' ');
  const statements = sql.match(/\b(?:(?:create|alter|drop) policy|drop table)\b[^;]*;/gi) ?? [];

  for (const statement of statements) {
    const dropped = statement.match(/^drop table (?:if exists )?([\w."]+)/i);
    if (dropped) {
      for (const [key, policy] of policies) {
        if (policy.table === tableName(dropped[1])) policies.delete(key);
      }
      continue;
    }

    const head = statement.match(/^(create|alter|drop) policy (?:if exists )?("[^"]+"|\w+) on ([\w."]+)/i);
    // 動的 SQL など、読み取れない書き方は見落とさずに失敗させる
    if (!head) throw new Error(`ポリシー定義を読み取れません: ${statement}`);
    const [, action, name, rawTable] = head;
    const table = tableName(rawTable);
    const policyName = name.replace(/"/g, '');
    const key = `${table} ${policyName}`;
    // ポリシー名に含まれる to や for を句と取り違えないよう、ヘッダーより後ろだけを読む
    const rest = statement.slice(head[0].length);
    const renamed = rest.match(/^ rename to ("[^"]+"|\w+)/i)?.[1].replace(/"/g, '');
    const { roles, using, withCheck } = clauses(renamed ? '' : rest);

    if (action.toLowerCase() === 'drop') {
      policies.delete(key);
    } else if (action.toLowerCase() === 'create') {
      policies.set(key, {
        name: policyName,
        table,
        command: rest.match(/ for (all|select|insert|update|delete)\b/i)?.[1].toLowerCase() ?? 'all',
        restrictive: / as restrictive\b/i.test(rest),
        roles: roles ?? ['public'],
        using,
        withCheck,
      });
    } else {
      const current = policies.get(key);
      if (!current) throw new Error(`alter の対象のポリシーがありません: ${statement}`);
      if (renamed) policies.delete(key);
      policies.set(renamed ? `${table} ${renamed}` : key, {
        ...current,
        name: renamed ?? current.name,
        roles: roles ?? current.roles,
        using: using ?? current.using,
        withCheck: withCheck ?? current.withCheck,
      });
    }
  }
  return [...policies.values()];
};

const appliesToAuthenticated = (policy: Policy): boolean =>
  policy.roles.some(role => role === 'authenticated' || role === 'public');

const coversCommand = (policy: Policy, command: Command): boolean =>
  policy.command === command || policy.command === 'all';

const hasTopLevelOr = (condition: string): boolean => {
  let outer = condition;
  while (/\([^()]*\)/.test(outer)) outer = outer.replace(/\([^()]*\)/g, '');
  return / or /i.test(outer);
};

// Storage の permissive ポリシーが書けるバケット。1 つに特定できなければ undefined
const bucketOf = (condition: string | undefined): string | undefined => {
  if (!condition || hasTopLevelOr(condition)) return undefined;
  return condition.match(/^bucket_id = '([^']+)'(?: and |$)/i)?.[1];
};

const isEditorCondition = (condition: string, bucket: string | undefined): boolean => {
  const editor = /^(?:\(select (?:public\.)?current_user_can_edit\(\)\)|(?:public\.)?current_user_can_edit\(\))$/i;
  if (editor.test(condition)) return true;
  const prefix = `bucket_id <> '${bucket}' or `;
  return bucket !== undefined && condition.startsWith(prefix) && editor.test(condition.slice(prefix.length));
};

const guards = (policy: Policy, command: Command, bucket: string | undefined): boolean => {
  const { using, withCheck } = policy;
  if (command === 'insert') return withCheck !== undefined && isEditorCondition(withCheck, bucket);
  if (using === undefined || !isEditorCondition(using, bucket)) return false;
  // update で with check を省くと、PostgreSQL は using を新しい行にも適用する
  return command === 'delete' || withCheck === undefined || isEditorCondition(withCheck, bucket);
};

// 書き込みのときに評価される条件。with check を省いたポリシーは、using が新しい行にも適用される
const writeConditions = (policy: Policy, command: Command): (string | undefined)[] => [
  ...(command === 'insert' ? [] : [policy.using]),
  ...(command === 'delete' ? [] : [policy.withCheck ?? policy.using]),
];

const isAdminCondition = (condition: string | undefined): boolean => condition !== undefined
  && /^(?:id|"organizationId") = \(select (?:public\.)?current_user_organization_id\(\)\) and \(select (?:public\.)?current_user_is_admin\(\)\)$/i
    .test(condition);

interface Write {
  policy: Policy;
  command: Command;
}

const exceptionKey = ({ policy, command }: Write): string => `${policy.table} ${command} ${policy.name}`;

const isExcepted = (write: Write): boolean => {
  const key = exceptionKey(write);
  if (!Object.hasOwn(exceptions, key)) return false;
  return !exceptions[key].adminOnly || writeConditions(write.policy, write.command).every(isAdminCondition);
};

// restrictive ポリシーが足りない書き込みを、ポリシーとコマンドの組で返す
const findUnguarded = (migrations: string[]): Write[] => {
  const policies = replay(migrations).filter(appliesToAuthenticated);
  const restrictive = policies.filter(policy => policy.restrictive);
  const missing: Write[] = [];

  for (const policy of policies.filter(p => !p.restrictive)) {
    for (const command of commands.filter(c => coversCommand(policy, c))) {
      const conditions = policy.table === 'storage.objects'
        ? writeConditions(policy, command)
        : [undefined];
      const guarded = conditions.every(condition => restrictive.some(candidate => (
        candidate.table === policy.table
        && coversCommand(candidate, command)
        && guards(candidate, command, bucketOf(condition))
      )));
      if (!guarded) missing.push({ policy, command });
    }
  }
  return missing;
};

const unguardedWrites = (migrations: string[]): string[] =>
  [...new Set(findUnguarded(migrations).map(({ policy, command }) => `${policy.table} ${command}`))].sort();

const migrationsDir = path.join(process.cwd(), 'supabase/migrations');
const migrations = readdirSync(migrationsDir)
  .filter(name => name.endsWith('.sql'))
  .sort()
  .map(name => readFileSync(path.join(migrationsDir, name), 'utf8'));

describe('閲覧者の書き込みを止める restrictive ポリシー', () => {
  const violations = (extra: string[] = []): string[] =>
    findUnguarded([...migrations, ...extra]).filter(write => !isExcepted(write)).map(exceptionKey);

  it('例外の一覧にない書き込みポリシーには、すべて restrictive ポリシーがある', () => {
    expect(violations()).toEqual([]);
  });

  it('例外の一覧に、不要になった項目が残っていない', () => {
    const unguarded = findUnguarded(migrations).map(exceptionKey);
    expect(Object.keys(exceptions).filter(key => !unguarded.includes(key))).toEqual([]);
  });

  it('例外のあるテーブルでも、別の書き込みポリシーを足したら検出する', () => {
    expect(violations([
      'create policy "invites_insert_members" on invites for insert to authenticated with check (true);',
    ])).toEqual(['invites insert invites_insert_members']);
  });

  it.each([
    'using (id = (select current_user_organization_id()))',
    'with check (id = (select current_user_organization_id()))',
    'using (id = (select current_user_organization_id()) and (select current_user_is_admin()) or true)',
  ])('管理者に限定する条件を外したら、例外にあっても検出する: %s', (body) => {
    expect(violations([`alter policy "organizations_update_own" on organizations ${body};`]))
      .toEqual(['organizations update organizations_update_own']);
  });
});

describe('付け忘れの判定', () => {
  const permissive = (command: string, table = 'reports') =>
    `create policy "p" on public.${table} for ${command} to authenticated using (true) with check (true);`;
  const editor = '(select public.current_user_can_edit())';
  const restrictive = (command: string, body: string, table = 'reports') =>
    `create policy "r_${command}" on public.${table} as restrictive for ${command} to authenticated ${body};`;

  it('restrictive ポリシーが無いテーブルを検出する', () => {
    expect(unguardedWrites([permissive('insert')])).toEqual(['reports insert']);
  });

  it('for all と for の省略は、3 つの書き込みすべてを対象にする', () => {
    const all = ['reports delete', 'reports insert', 'reports update'];
    expect(unguardedWrites([permissive('all')])).toEqual(all);
    expect(unguardedWrites(['create policy p on reports using (true);'])).toEqual(all);
  });

  it('同じコマンドの restrictive ポリシーがあれば通す', () => {
    expect(unguardedWrites([
      permissive('delete'), restrictive('delete', `using (${editor})`),
    ])).toEqual([]);
    expect(unguardedWrites([
      permissive('delete'), restrictive('insert', `with check (${editor})`),
    ])).toEqual(['reports delete']);
  });

  it.each([
    'using (true)',
    `using (${editor} or true)`,
    `using (${editor}) with check (true)`,
  ])('条件が弱い restrictive ポリシーは数えない: %s', (body) => {
    expect(unguardedWrites([permissive('update'), restrictive('update', body)])).toEqual(['reports update']);
  });

  it('後のマイグレーションで外した・弱めたポリシーを検出する', () => {
    const base = [permissive('delete'), restrictive('delete', `using (${editor})`)];
    expect(unguardedWrites([...base, 'drop policy "r_delete" on public.reports;'])).toEqual(['reports delete']);
    expect(unguardedWrites([...base, 'alter policy "r_delete" on public.reports using (true);']))
      .toEqual(['reports delete']);
  });

  it('ポリシー名の to や for を、ロールやコマンドと取り違えない', () => {
    expect(unguardedWrites([
      'create policy "allow members to delete for cleanup" on reports for delete to authenticated using (true);',
    ])).toEqual(['reports delete']);
  });

  it('Storage はバケットごとに確かめる', () => {
    const write = (bucket: string) =>
      `create policy "${bucket}" on storage.objects for delete to authenticated using (bucket_id = '${bucket}');`;
    const guard = `create policy g on storage.objects as restrictive for delete to authenticated
      using (bucket_id <> 'a' or ${editor});`;
    expect(unguardedWrites([write('a'), guard])).toEqual([]);
    expect(unguardedWrites([write('a'), write('b'), guard])).toEqual(['storage.objects delete']);
  });

  it('読み取れないポリシー定義は失敗させる', () => {
    expect(() => unguardedWrites(["execute format('create policy %I on %I', a, b);"])).toThrow();
  });
});
