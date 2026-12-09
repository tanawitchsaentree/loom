// A ticket's user flow, read from the Journey section of its UX doc (docs/ux/<key>.md in the project).
// The doc stays the one place the flow is written: Loom only reads it. Format it understands:
//   ## Journey
//   ### A. Reassign my own claim (Claim Overview)
//   1. Trigger. Mara reads the claim ...
//      - Sees: ...   - Believes: ...   - Does: ...   - Feels: ...
//   2. ...
// Also read: one flow with no ### (steps right under ## Journey), "## Journey A: title (screen)"
// as its own flow, the four lines with or without a dash, "Knows" or "Thinks" for Believes, and
// "(AC-01)" in a title as the flow's cases. Steps without the four lines are fine (one line each).
// Plain bullets count as steps when a flow has no numbered ones.

export interface FlowStep { n: number; text: string; sees?: string; believes?: string; does?: string; feels?: string }
export interface Flow { letter: string; title: string; where: string | null; steps: FlowStep[]; acs: string[] }

const clean = (s: string) => s.replace(/\*\*/g, '').replace(/`/g, '').trim();

export function parseJourney(md: string | null | undefined): Flow[] {
  if (!md) return [];
  const lines = md.split('\n');
  const flows: Flow[] = [];
  let inJourney = false;
  let flow: Flow | null = null;
  let step: FlowStep | null = null;
  let body: string[] = [];
  const close = () => {
    if (flow) {
      if (!flow.steps.length) {
        // No numbered steps: plain bullets are the steps.
        flow.steps = body.filter((l) => /^\s*[-*]\s+/.test(l)).map((l, i) => ({ n: i + 1, text: clean(l.replace(/^\s*[-*]\s+/, '')) }));
      }
      flow.acs = [...new Set((body.join('\n').match(/AC-\d+/g) ?? []))];
      flows.push(flow);
    }
    flow = null;
    step = null;
    body = [];
  };
  const start = (letter: string | undefined, text: string) => {
    const paren = /\(([^)]+)\)\s*$/.exec(text);
    const inParen = paren?.[1] ?? '';
    const isCases = /AC-\d+/.test(inParen);
    flow = {
      letter: letter ?? String.fromCharCode(65 + flows.length), title: clean(paren ? text.slice(0, paren.index) : text) || 'Main flow',
      where: paren && !isCases ? inParen : null, steps: [], acs: [],
    };
    if (isCases) body.push(inParen);
  };
  for (const line of lines) {
    const h2 = /^## (.*)$/.exec(line);
    if (h2) {
      close();
      const j = /^(?:User )?Journey\b[\s:]*(?:([A-Z])\b[.:]?\s*)?(.*)$/i.exec(h2[1]);
      inJourney = !!j;
      // "## Journey A: close one claim (Claim Overview)" is a flow by itself.
      if (j && (j[1] || j[2].trim())) start(j[1], j[2].trim());
      continue;
    }
    if (!inJourney) continue;
    const h = /^### (?:([A-Z])[.:]\s+)?(.+)$/.exec(line);
    if (h) {
      close();
      start(h[1], h[2]);
      continue;
    }
    const num = /^(\d+)\.\s+(.+)$/.exec(line);
    // Steps right under "## Journey" with no ### above: one flow for the whole ticket.
    if (!flow && num) start(undefined, 'Main flow');
    // flow is set inside start(); TypeScript cannot see that through the closure.
    const cur = flow as Flow | null;
    if (!cur) continue;
    body.push(line);
    if (num) {
      step = { n: +num[1], text: clean(num[2]) };
      cur.steps.push(step);
      continue;
    }
    const part = /^\s*(?:[-*]\s+)?(Sees|Knows\/believes|Knows|Believes|Thinks|Does|Feels):\s*(.+)$/i.exec(line);
    if (part && step) {
      const k = part[1].toLowerCase();
      const key = k === 'sees' ? 'sees' : k === 'does' ? 'does' : k === 'feels' ? 'feels' : 'believes';
      step[key] = step[key] ? `${step[key]} ${clean(part[2])}` : clean(part[2]);
    }
  }
  close();
  return flows;
}

/** The case to open for a flow: an AC the flow names, else the first built AC that opens on the flow's screen. */
export function flowCase(flow: Flow, acs: { id: string; statement: string; buildStatus: string }[]): string | null {
  const built = acs.filter((a) => a.buildStatus !== 'todo');
  const named = flow.acs.find((id) => built.some((a) => a.id === id));
  if (named) return named;
  if (flow.where) {
    const w = flow.where.toLowerCase();
    const hit = built.find((a) => (/Opens:\*?\*?\s*([^\n.]+)/.exec(a.statement)?.[1] ?? '').toLowerCase().includes(w));
    if (hit) return hit.id;
  }
  return null;
}
