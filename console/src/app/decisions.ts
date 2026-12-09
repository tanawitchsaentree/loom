// Decisions on a ticket's design notes, without waiting for the BA: Claude picks and builds a
// provisional choice (ticket schema v2.9, designNotes[].provisional), the BA's feedback is pasted in
// later and turns choices into confirmed or rejected. A provisional choice never unblocks Final.
import type { WsDesignNote } from './workspace';

export interface DecideTicket { key: string; title: string; file: string; notesWaiting: WsDesignNote[] }

const noteLine = (n: WsDesignNote) =>
  `- ${n.id} (${n.kind}${n.acs?.length ? `, ${n.acs.join(', ')}` : ''}): ${n.text}${n.why ? ` Why it is open: ${n.why}` : ''}${n.askWho ? ` Ask: ${n.askWho}.` : ''}`;

/** Notes Claude still has to decide: waiting, and no provisional choice yet. */
export const undecided = (t: DecideTicket) => t.notesWaiting.filter((n) => !n.provisional);
export const provisional = (t: DecideTicket) => t.notesWaiting.filter((n) => !!n.provisional);

/** "Let Claude decide and build": the task, sent with a short visible line. */
export function decideTask(t: DecideTicket, now = new Date()): string {
  const notes = undecided(t);
  return [
    `Task from Loom: let Claude decide and build, ticket ${t.key} "${t.title}" (public/tickets/${t.file}).`,
    `The BA has not answered these design notes yet. So the work does not wait, decide each one now and build the prototype on your choice:`,
    ...notes.map(noteLine),
    '',
    'For each note, in order:',
    '1. Pick the most defensible answer from the ticket file (its ACs), docs/ux/' + t.key.toLowerCase() + '.md if it exists, the Jira data in public/workspace/jira.json and the repo\'s own knowledge (PROJECT.md, docs/, the existing screens). Prefer what the ticket and the existing product already imply; when two readings are close, take the one that is easier to change later.',
    `2. Write it into that note in public/tickets/${t.file} as provisional: { "choice": "<one plain sentence>", "why": "<one plain sentence>", "by": "Claude", "at": "${now.toISOString()}" }. Do NOT change status: it stays "waiting", so Final stays blocked and dev must not build on it until a person confirms (PROJECT.md, designNotes v2.9).`,
    '3. Change the prototype screens, mock data and ACs to match the choice where it needs a change, on main (not an idea branch), following CLAUDE.md. This button is the hand-off, so it is the approval: put the pre-build answers in the commit message instead of waiting.',
    '4. Run npm run pre-commit and fix what it reports. Commit with the note ids in the message. Then add that commit\'s short hash to builtIn of the notes it built, run npm run workspace:sync -- --key ' + t.key + ' and commit that too.',
    'Tell the designer the progress one note at a time. End with a table: note, Claude\'s call, why (one line), commit. Then one line: "<n> decided by Claude, waiting for the BA".',
  ].join('\n');
}

/** "Paste feedback": sent in front of what the designer pastes (text, a Jira comment, a screenshot). */
export function feedbackTask(t: DecideTicket, now = new Date()): string {
  return [
    `Task from Loom: BA or PO feedback for ticket ${t.key} "${t.title}" (public/tickets/${t.file}). The feedback is the designer's message below, and any screenshot with it.`,
    'Map it to the design notes in the ticket file. Waiting notes now:',
    ...t.notesWaiting.map((n) => `${noteLine(n)}${n.provisional ? ` Claude's call so far: ${n.provisional.choice}` : ''}`),
    '',
    'For each note the feedback answers:',
    `- status "confirmed" or "rejected"; decidedBy from the feedback: the person's name only if the feedback names them, else their role (for example "BA" or "PO"); never invent a name. decidedAt "${now.toISOString().slice(0, 10)}". Remove provisional.`,
    '- rejected (or confirmed with a change): change the screens, mock data and ACs to what the feedback says.',
    'Notes the feedback does not answer stay exactly as they are. If the feedback is unclear for a note, leave that note and say why.',
    'First show a table: note, before, after, what changes in the prototype. Then make the change (Loom shows one Go card for it), run npm run pre-commit, run npm run workspace:sync -- --key ' + t.key + ', and commit with the note ids in the message.',
  ].join('\n');
}

/** "Copy questions for the BA": a short numbered list, ready for Jira or Teams. */
export function questionsText(t: DecideTicket): string {
  const lines = t.notesWaiting.filter((n) => n.kind !== 'added').map((n, i) => {
    const call = n.provisional ? ` Our current choice: ${n.provisional.choice}` : '';
    return `${i + 1}. ${n.text}${call} (${n.id}${n.acs?.length ? `, ${n.acs.join(', ')}` : ''})`;
  });
  return [`${t.key} ${t.title}: ${lines.length} design question${lines.length === 1 ? '' : 's'} to confirm`, '', ...lines, '', 'Reply with yes, no or what it should be, per number.'].join('\n');
}
