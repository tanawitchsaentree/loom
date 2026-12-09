// User flow v2 (docs/user-flow-v2.md): the two files Loom reads and writes in the prototype repo, and
// the checks every file passes before it is saved or drawn. Claude's answer is checked here; an answer
// that fails is never written, and the reasons come back in plain words.
//
//   docs/ux/flows/domain.json   one map of the work for the whole project (stages > steps)
//   docs/ux/flows/<KEY>.json    one ticket: where it sits on the map, its own flows, gaps, questions

const KINDS = ['flow', 'content', 'rule', 'visual', 'data', 'research'];
const CHANGES = ['new', 'changed', 'rule', 'state', 'visual', 'same', 'removed'];
const FLOW_TYPES = ['task', 'roles', 'state', 'decision', 'navigation'];
const SHAPES = ['step', 'decision', 'terminal'];
const CONFIDENCE = ['stated', 'assumed'];

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const arr = (v) => (Array.isArray(v) ? v : []);
const EM = /—/;

/** Problems with a domain map, as plain sentences. Empty = good. */
function checkDomain(d) {
  const p = [];
  if (!d || typeof d !== 'object') return ['The map is not an object.'];
  if (!Array.isArray(d.stages) || !d.stages.length) p.push('The map has no stages.');
  const ids = new Set();
  for (const [i, s] of arr(d.stages).entries()) {
    if (!isStr(s.id) || !isStr(s.title)) p.push(`Stage ${i + 1} needs an id and a title.`);
    if (!Array.isArray(s.steps) || !s.steps.length) p.push(`Stage ${s.title ?? i + 1} has no steps.`);
    for (const st of arr(s.steps)) {
      if (!isStr(st.id) || !isStr(st.title)) { p.push(`A step in ${s.title ?? 'a stage'} needs an id and a title.`); continue; }
      if (ids.has(st.id)) p.push(`Step id ${st.id} is used twice.`);
      ids.add(st.id);
      if (st.roles && !Array.isArray(st.roles)) p.push(`Step ${st.id}: roles must be a list.`);
    }
  }
  if (EM.test(JSON.stringify(d))) p.push('The map uses an em dash; Loom never shows one.');
  return p;
}

/** Every step id of a map. */
const stepIds = (d) => new Set(arr(d?.stages).flatMap((s) => arr(s.steps).map((x) => x.id)));

/** Problems with one ticket's analysis against the map, as plain sentences. Empty = good. */
function checkTicket(a, domain) {
  const p = [];
  if (!a || typeof a !== 'object') return ['The analysis is not an object.'];
  if (!isStr(a.key)) p.push('It does not say which ticket it is.');
  if (!KINDS.includes(a.kind)) p.push(`Kind must be one of ${KINDS.join(', ')}.`);
  if (!isStr(a.summary)) p.push('It needs a one-line summary of what the ticket changes.');
  const steps = stepIds(domain);
  if (!Array.isArray(a.anchors)) p.push('Anchors must be a list (it may be empty only for research).');
  for (const an of arr(a.anchors)) {
    if (!steps.has(an.step)) p.push(`Anchor ${an.step} is not a step on the map.`);
    if (!CHANGES.includes(an.change)) p.push(`Anchor ${an.step}: change must be one of ${CHANGES.join(', ')}.`);
    if (!isStr(an.what)) p.push(`Anchor ${an.step}: say what changes there.`);
    if (!isStr(an.source)) p.push(`Anchor ${an.step}: say where that comes from (an AC, the description, the UX doc, a route).`);
    if (!CONFIDENCE.includes(an.confidence)) p.push(`Anchor ${an.step}: confidence must be stated or assumed.`);
  }
  if (a.kind === 'flow' && !arr(a.flows).length) p.push('A ticket with a user flow needs at least one flow.');
  for (const [i, f] of arr(a.flows).entries()) {
    const name = f.title ?? `flow ${i + 1}`;
    if (!FLOW_TYPES.includes(f.type)) p.push(`${name}: type must be one of ${FLOW_TYPES.join(', ')}.`);
    if (!isStr(f.title)) p.push(`Flow ${i + 1} needs a title.`);
    const ids = new Set();
    for (const n of arr(f.nodes)) {
      if (!isStr(n.id) || !isStr(n.text)) { p.push(`${name}: every box needs an id and words.`); continue; }
      if (ids.has(n.id)) p.push(`${name}: box id ${n.id} is used twice.`);
      ids.add(n.id);
      if (n.shape && !SHAPES.includes(n.shape)) p.push(`${name}: box ${n.id} shape must be step, decision or terminal.`);
      if (n.change && !CHANGES.includes(n.change)) p.push(`${name}: box ${n.id} change is not one Loom knows.`);
      if (n.confidence && !CONFIDENCE.includes(n.confidence)) p.push(`${name}: box ${n.id} confidence must be stated or assumed.`);
    }
    if (!arr(f.nodes).length) p.push(`${name} has no boxes.`);
    for (const e of arr(f.edges)) if (!ids.has(e.from) || !ids.has(e.to)) p.push(`${name}: a line goes from ${e.from} to ${e.to}, and one end is not a box.`);
  }
  for (const g of arr(a.gaps)) if (!isStr(g.text) || !isStr(g.question)) p.push('Every gap needs what is missing and the question to ask.');
  for (const q of arr(a.questions)) if (!isStr(q.text)) p.push('Every open question needs words.');
  if (EM.test(JSON.stringify(a))) p.push('It uses an em dash; Loom never shows one.');
  return p;
}

/** Pull the first JSON object out of Claude's answer (it may wrap it in a ```json fence). */
function jsonFrom(text) {
  const t = String(text ?? '');
  const fence = /```(?:json)?\s*\n([\s\S]*?)```/.exec(t);
  const body = fence ? fence[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  return JSON.parse(body);
}

module.exports = { KINDS, CHANGES, FLOW_TYPES, checkDomain, checkTicket, stepIds, jsonFrom };
