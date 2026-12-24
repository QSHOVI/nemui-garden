// 깃허브에서 공개 활동을 읽어 정원 데이터(garden-data.js)와 프로필 그림(garden.svg)을 만든다.
// GITHUB_TOKEN=... node grow.mjs <깃허브 아이디>
import { writeFileSync } from 'node:fs';
import { draw } from './draw.mjs';

const login = process.argv[2], token = process.env.GITHUB_TOKEN;
if (!login || !token) { console.error('사용법: GITHUB_TOKEN=... node grow.mjs <깃허브 아이디>'); process.exit(1); }

// 커밋은 한 번에 100개까지만 오므로, 더 있으면 이어서 읽는다.
// shortcut: 저장소마다 최근 1만 개까지만 읽는다. 더 많은 저장소는 심은 날이 실제보다 늦게 나온다.
const COMMITS = `defaultBranchRef { target { ... on Commit { history(first: 100, after: $after) { nodes { authoredDate author { name } } pageInfo { hasNextPage endCursor } } } } }`;
const ask = async (fields, variables) => {
  const reply = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'user-agent': 'nemui-garden' }, body: JSON.stringify({ query: `query($login: String!, $after: String${variables ? ', $name: String!' : ''}) { user(login: $login) { ${fields} } }`, variables: { login, ...variables } }) });
  const { data, errors } = await reply.json();
  if (errors?.length || !data?.user) { console.error('깃허브 응답 오류:', reply.status, JSON.stringify(errors)); process.exit(1); }
  return data.user;
};

// privacy: PUBLIC — 비공개 저장소는 이름도 가져오지 않는다. 활동 횟수는 프로필에 이미 공개된 달력 그대로다.
// shortcut: 최근에 올린 저장소 100개까지만 본다. 심는 건 16포기라 충분하고, 더 심게 되면 이어서 읽어야 한다.
const user = await ask(`login
  contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount } } } }
  repositories(first: 100, privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes {
    name description url homepageUrl stargazerCount isPrivate primaryLanguage { name color } ${COMMITS}
  } }`);
const repos = user.repositories.nodes.filter(r => !r.isPrivate);
for (const repo of repos) {
  repo.commits = [];
  for (let part = repo; part;) {
    const history = part.defaultBranchRef?.target.history;
    repo.commits.push(...history?.nodes ?? []);
    part = history?.pageInfo.hasNextPage && repo.commits.length < 1e4 && (await ask(`repository(name: $name) { ${COMMITS} }`, { name: repo.name, after: history.pageInfo.endCursor })).repository;
  }
}

const localDate = iso => new Date(iso).toLocaleDateString('sv'); // 실행한 곳의 시간대(TZ)로 YYYY-MM-DD
const calendar = user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
const garden = {
  user: user.login,
  today: [calendar.at(-1).date, localDate(Date.now())].sort().at(-1), // 달력은 다른 시간대라 하루 늦을 수 있다
  start: calendar[0].date,
  counts: calendar.map(d => d.contributionCount),
  repos: repos.map(r => {
    const days = {};
    for (const c of r.commits) if (!/\[bot\]$/.test(c.author?.name)) days[localDate(c.authoredDate)] = (days[localDate(c.authoredDate)] ?? 0) + 1;
    return { name: r.name, about: r.description, url: r.url, home: /^https?:\/\//.test(r.homepageUrl) ? r.homepageUrl : null, lang: r.primaryLanguage?.name ?? null, color: r.primaryLanguage?.color ?? null, stars: r.stargazerCount, days };
  }),
};
writeFileSync('garden-data.js', `globalThis.GARDEN = ${JSON.stringify(garden, null, 1)};\n`);
writeFileSync('garden.svg', draw(garden));
console.log(`${garden.user} ${garden.start}~${garden.today} · 활동 ${garden.counts.reduce((a, b) => a + b, 0)}번 · 공개 프로젝트 ${garden.repos.length}개`);
