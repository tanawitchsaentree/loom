// User flow v2 without Claude: the checks refuse bad answers in plain words, and status() moves
// through needs-domain, not-analysed, analysed, no-flow, needs-answers and stale on a throwaway folder.
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const req = createRequire(import.meta.url);
const { checkDomain, checkTicket, jsonFrom } = req('../console/electron/flow-schema.cjs');
const fa = req('../console/electron/flow-analysis.cjs');
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };

const domain = { version: 1, stages: [{ id: 'fnol', title: 'First notice', steps: [{ id: 'fnol-capture', title: 'Capture the loss', roles: ['Claims handler'] }] }] };
ok(checkDomain(domain).length === 0, 'a good map passes');
ok(checkDomain({ stages: [] }).some((p) => /no stages/.test(p)), 'a map without stages is refused');
ok(checkDomain({ stages: [{ id: 'a', title: 'A', steps: [{ id: 'x', title: 'X' }, { id: 'x', title: 'Y' }] }] }).some((p) => /twice/.test(p)), 'a step id used twice is refused');
ok(checkDomain({ stages: [{ id: 'a', title: 'A — b', steps: [{ id: 'x', title: 'X' }] }] }).some((p) => /em dash/.test(p)), 'an em dash is refused');
const good = { key: 'BMPCC-1', kind: 'flow', summary: 'Adds a check', anchors: [{ step: 'fnol-capture', change: 'changed', what: 'A new check', source: 'AC-01', confidence: 'stated' }],
  flows: [{ type: 'task', title: 'Capture', nodes: [{ id: 'n1', text: 'Opens FNOL' }, { id: 'n2', text: 'Done', shape: 'terminal' }], edges: [{ from: 'n1', to: 'n2' }] }], gaps: [], questions: [] };
ok(checkTicket(good, domain).length === 0, 'a good analysis passes');
ok(checkTicket({ ...good, anchors: [{ ...good.anchors[0], step: 'nowhere' }] }, domain).some((p) => /not a step on the map/.test(p)), 'an anchor off the map is refused');
ok(checkTicket({ ...good, flows: [] }, domain).some((p) => /at least one flow/.test(p)), 'kind flow without a flow is refused');
ok(checkTicket({ ...good, kind: 'content', flows: [] }, domain).length === 0, 'a content ticket without flows passes');
ok(checkTicket({ ...good, flows: [{ ...good.flows[0], edges: [{ from: 'n1', to: 'n9' }] }] }, domain).some((p) => /one end is not a box/.test(p)), 'a line to a missing box is refused');
ok(jsonFrom('Here:\n```json\n{"a":1}\n```').a === 1 && jsonFrom('x {"b":2} y').b === 2, 'JSON is read from a fence or plain text');

const repo = mkdtempSync(join(tmpdir(), 'flowv2-'));
mkdirSync(join(repo, 'public', 'tickets'), { recursive: true });
mkdirSync(join(repo, 'docs', 'ux', 'flows'), { recursive: true });
writeFileSync(join(repo, 'public', 'tickets', 'bmpcc-1.json'), '{"title":"T"}');
ok(fa.status(repo, 'BMPCC-1').state === 'needs-domain', 'no map: needs-domain');
writeFileSync(join(repo, 'docs', 'ux', 'flows', 'domain.json'), JSON.stringify(domain));
ok(fa.status(repo, 'BMPCC-1').state === 'not-analysed', 'map, no analysis: not-analysed');
const save = (a) => writeFileSync(join(repo, 'docs', 'ux', 'flows', 'BMPCC-1.json'), JSON.stringify({ ...a, inputs: fa.ticketInputs(repo, 'BMPCC-1').hashes }));
save(good);
ok(fa.status(repo, 'BMPCC-1').state === 'analysed', 'analysed');
save({ ...good, kind: 'content', flows: [] });
ok(fa.status(repo, 'BMPCC-1').state === 'no-flow', 'content kind: no-flow');
save({ ...good, questions: [{ text: 'Who?', changesFlow: true }] });
ok(fa.status(repo, 'BMPCC-1').state === 'needs-answers', 'a question that changes the flow: needs-answers');
save(good);
writeFileSync(join(repo, 'public', 'tickets', 'bmpcc-1.json'), '{"title":"T2"}');
const st = fa.status(repo, 'BMPCC-1');
ok(st.state === 'stale' && st.changed.includes('the ticket file'), `ticket file changed: stale (${st.changed.join(', ')})`);
ok(fa.saveOverrides(repo, 'BMPCC-1', { kind: 'visual' }) && fa.status(repo, 'BMPCC-1').analysis.overrides.kind === 'visual', 'overrides are saved apart');
// Nothing from the Jira snapshot that is not already public: teams, people, other projects' keys.
ok(fa.leaks({ s: 'Owned by Titans, see MPDI-464066' }, ['Titans'], 'BMPCC-\\d+').length === 2, 'a Jira team and another project key are refused');
ok(fa.leaks({ s: 'BMPCC-22395 opens the dashboard' }, ['Titans'], 'BMPCC-\\d+').length === 0, 'this project own keys are fine');
mkdirSync(join(repo, 'public', 'workspace'), { recursive: true });
writeFileSync(join(repo, 'public', 'workspace', 'jira.json'), JSON.stringify({ issues: [{ team: 'Claims - Titans', assignee: 'Doe, Jane (Allianz)' }, { team: 'Claims - Commercial' }] }));
writeFileSync(join(repo, 'public', 'tickets', 'known.json'), '{"t":"Commercial claims"}');
const words = fa.forbidden(repo);
ok(words.includes('Titans') && words.includes('Jane Doe') && !words.includes('Commercial'), 'teams and people are forbidden, words the tickets already use are not');
console.log(problems.length ? `${problems.length} problems` : 'no problems');
process.exit(problems.length ? 1 : 0);
