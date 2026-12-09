# Loom: journeys, states and scenarios (draft v0.1, nothing built yet)

Status: a planning document, written so decisions can be made before building. There is no code and no real UI. Exact screen details wait for the design system the user will send.

## 0. Assumptions used (if any of these is wrong, the plan has to change)

- A-1: Collaboration relies mainly on git. There is no central Loom server.
- A-2: No connection to Azimuth in the first version.
- A-3: No server-side CI, as this repo already works (deploy from the machine, not through CI because of Nexus). Loom's "CI/CD" is therefore steps that run on the machine and record their results in git.
- A-4: The main user is a designer using their own Claude Code, not a dev.
- A-5: I mentioned Supabase because I saw in CLAUDE.md that the tracker uses it. The user said there is none. This plan does not depend on it.
- A-6: Loom is a separate product, not part of the claim management prototype (where the repo lives must be decided in section 10).

## 1. Principles

1. **Understood on sight, no manual needed.** Every status uses plain human language, not pipeline terms.
2. **Nothing happens unseen.** Every time Loom is about to write to git, it says first what it will do, and it can be undone.
3. **Small when alone, grows as people join.** A team of 1 does not go through the rituals of a team of 10.
4. **Block only for a reason that can be explained.** If it blocks, it must say why and what to do next, and it can be skipped with a recorded reason.
5. **No profiles of people.** It only knows who holds what right now, and holds expire.

## 2. States of one piece of work (called a "unit": a page, a shared component, or a token set)

The path the user sees (one bar per unit):

```
คิด  >  จอง  >  ทำ  >  ตรวจ  >  ให้คนดู  >  พร้อม  >  แช่แข็ง vN
```

(Think > Claim > Make > Check > Show people > Ready > Freeze vN)

What each step means, and what happens in git:

- **Think:** the unit is on the map, nobody holds it yet. Nothing is in git except the list.
- **Claim:** someone holds it. Loom writes a claim file (unit name, who, when it expires) to a special branch named `loom/claims` and pushes. If the push is rejected, someone else claimed it first: pull, then tell the user who holds it. This is the locking mechanism git gives for free, and claims never overlap.
- **Make:** the work lives on that unit's branch (`loom/<unit>/<ผู้ทำ>`, the last part being the maker).
- **Check:** Loom runs the check set on the machine and records the result with the commit it checked (the result goes stale as soon as there is a new commit).
- **Show people:** opens a PR with a summary Loom writes, including the evidence.
- **Ready:** passed review and passed the checks. Not published yet.
- **Freeze vN:** adds a tag (same approach as `proto-version.mjs` in this repo: Draft, Presented, Final, Superseded) and publishes a link that does not change.

Steps that can go back: every step before "Freeze" can step back. Freezing does not delete; a freeze is replaced by vN+1 (Superseded).

## 3. "CI/CD" that is easy to understand: check, send, freeze

Named in the words of people who do design work, not with the word pipeline on screen:

- **Check (instead of CI):** a set of questions Loom answers from the real files, named as sentences, for example "Does it use only design system parts?", "Are colours and spacing bound to tokens?", "Are all states there (empty, loading, error)?", "Does it pass the accessibility criteria?", "Do Figma and the code match?", "Is the evidence still fresh?". The starting set has six. The team can add more. Each one gives: pass, fail with a one-sentence fix, or "don't know" (cannot be measured). Never guess a pass.
- **Send (instead of the review step):** Loom opens the PR and gathers the evidence on one page.
- **Freeze (instead of CD):** adds a tag, creates a link that does not change, states the status. One command; the visible result is a link.
- Check results are stored as files in the `.loom/runs/` folder, tied to the commit checked. Accepted limitation: results run on a machine can be faked. The first version accepts this because it is trust within the team, not a security system.

## 4. Team size: rules that grow with the number of people

Loom counts git authors over 30 days and suggests a level. The user can change it.

- **Solo (1 person):** a claim is just a reminder note to yourself. Review is a self-check list after a break (no second person required). No approval for shared components.
- **Pair (2 people):** see each other's claims, warn on clashes, do not block. Cross review is the default.
- **Small team (3 to 5 people):** claims are enforced by a hook (prevents editing files of a unit someone else holds). The maker and the reviewer must be different people. Shared components need the owner's agreement.
- **Studio (6 to 10 people):** split into "areas", each area has an owner. Changes to shared components go through the owner. There is a freeze queue so two people cannot release versions at the same time, and there is a daily summary page.

## 5. Users and how they feel (empathy)

- **Someone starting a new project:** afraid of setting things up wrong from the start, and wants a first win fast. Must get a first page that passes the checks in about ten minutes.
- **Someone bringing in a project already under way:** afraid Loom will judge the existing work as bad, and afraid it will change existing things. Must see it as a "map", not a "grade", and nothing changes until they confirm.
- **Someone who just joined the team:** feels behind. Needs to know what is mine, who holds what, and what reasons have already been decided.
- **Reviewer:** has little time. Wants the evidence on one page and only the questions that really need a decision.
- **Studio lead:** wants to see the overall picture without asking anyone, and does not want to be seen as watching people.
- **Outside viewers (BA, management):** do not use Loom at all. They only see frozen links and the status, and never see Jira data (as already agreed in the versions project).
- **Real pain seen today:** getting into the company GitHub is blocked at several layers (token, SSO, Xcode license, VS Code popping up for a password). If Loom needs git, the designer fails at the first install. So there must be a **`loom doctor`** command that checks git, repo access, token and license, and says how to fix each one in plain language, one at a time. This is not an extra; it is the first gate of every journey.

## 6. Journeys and scenarios

Each one: trigger, what the user sees, unusual cases.

**J1 Start a new project (solo)**
- Trigger: the user runs `loom init` in a new folder.
- Sees: as few questions as possible (name, design system, stack). Runs `loom doctor` quietly first, creates `.loom/`, creates an empty map, suggests the first unit.
- Unusual: git does not work, or there is no remote: say plainly that solo work on the machine works now, but claiming with others does not yet, and say how to connect a remote.

**J2 Bring in a project already under way (brownfield)**
- Trigger: `loom adopt`
- Sees: an understanding report (read only): how many pages were found, which components match the design system, existing rule files (such as CLAUDE.md), branches and authors. Everything is marked "known" or "don't know", never guessed. Then it suggests: take the current state as **v0 as found (Inherited)**, and track units "one at a time, the first time someone touches them". It does not force moving everything at once.
- Trial mode (dry run) is the default. Nothing is written to the repo until confirmed.
- Unusual: the project has no known design system: it still works, but the design system checks all show "don't know", not "fail".

**J3 A second person joins**
- Sees: a three-line "Start here" page: my work right now, who holds what, the latest important reasons already decided (confirmed technique cards).
- Unusual: cannot connect to git yet: send them to `loom doctor`.

**J4 Two people want the same unit**
- Sees: the claim is rejected with details: who holds it, how much time is left. Options: ask them to release it, split off a sub-unit, wait, or take over when it expires.
- Unusual: offline: a "temporary" claim can be made and is confirmed when a push works. If it clashes, it says so as soon as the connection is back.

**J5 Change a shared component**
- Sees: the impact scope (how many pages use it) and the names of the people holding those pages now. From small team up, the component owner's agreement is required.
- Unusual: the owner is away: the area lead approves instead, and it is recorded.

**J6 The check set fails**
- Sees: each failed check as a sentence, with where it is wrong and a one-line fix. Can be skipped with a recorded reason (compare with this repo's `ASSUMPTION`).
- Unusual: a check cannot be measured: shows "don't know", not pass.

**J7 Review**
- Sees: one page: screenshot per AC, check results, the difference from the previous version, questions that need a decision. The reviewer answers: pass, request changes with a reason, or ask.
- Solo: use the self-check list after a break, and record that it was a self-review.

**J8 Freeze and share**
- Sees: a link that does not change, the status (Draft, Presented, Final) and the previous versions.
- Unusual: two people press freeze at the same time: a queue, first come first served, the other sees that they are waiting.

**J9 git clash (merge conflict)**
- Prevention: claims prevent most of them. If there is still a clash: Loom explains it visually (two versions of the same card, side by side) instead of showing `<<<<` markers.

**J10 Someone disappears or leaves mid-work**
- The claim expires by itself. The map page shows "stale claim" so a maintainer can take over, with the handover note the maker left (if any).

**J11 Figma moves away from the code (drift)**
- Sees: a list of what does not match (new tags the catalog does not know, swapped components), split by which side is newer. It does not choose for you.

**J12 Roll back**
- Sees: pick a frozen version, then start new work from it. Nothing is deleted.

## 7. Screens (a list, not pixels yet)

1. Start here (differs by team level)
2. Map (units, status, holder, expiry)
3. Unit page (seven-step path bar, check results, evidence, history of reasons)
4. Impact scope of a shared component
5. Review page
6. Freeze room (versions, links, queue)
7. Adopt report
8. `doctor` (machine and access check results)
9. Settings (team level, check set, expiry values)
10. Read-only page for outside viewers (published as a static page)

Every screen must be designed in all 6 states: empty, loading, error, partial data, offline, conflict. Each must also have accessibility criteria stated as numbers.

## 8. What is needed from the design system when it is sent

- System name and version, theme, density, light/dark mode
- The real component list, and the Figma file (if any) to build a catalog the way a9 does
- Tokens for colour, spacing, type, icons, fonts, and font licences
- The accessibility rules the team holds (WCAG level, touch target size)
- Angular or another framework (Loom's UI must be chosen to fit) and what is not allowed
- Two or three examples of "correct" pages, as reference examples

## 9. Build order (core before UI)

Reason: an exact UI needs a stable state model first, otherwise the screens get reworked every round.

- **P0 This document + the decisions in section 10**
- **P1 State core (no UI):** the `.loom/` file format, claims through the `loom/claims` branch, the commands `status`, `claim`, `release`, `doctor`. Tested with two clones on one machine simulating two people.
- **P2 Check set and freeze:** the check runner, results recorded and tied to a commit, freezing that borrows the approach from `proto-version.mjs`.
- **P3 Map page and unit page, read only**, on the design system that is sent, then add actions later.
- **P4 adopt:** bring in an existing project as a dry run. Test it on this claim management repo, which is a real and complex test case.
- **P5 Team levels and enforcing hooks**
- **P6 Pilot with 2 to 3 designers, measure results** (rework rounds, number of clashes, time until passing)

How to test many people without having many people: clone the repo two to ten times, each clone with a different git identity, driven by a script. Use it to replay J4, J5, J9, J10 as often as needed.

## 10. Decisions needed, and risks

Decisions needed:
1. Which repo Loom lives in (a new separate one per A-6, or in this one)
2. Whether `.loom/` lives in the project repo or separately (I suggest in the project, so one clone gets everything)
3. Can push rights on the `loom/claims` branch be restricted on the company GitHub (need to ask the admins)
4. Use enterprise GitHub PRs, or review in the app
5. Can outside viewers use GitHub Pages as they do now, for projects other than this prototype

Risks:
- The first gate (git, access, license) makes users fail before they see any value, so `doctor` must be built before anything else.
- Locking with git works when online. Offline only allows temporary claims.
- Check results run on a machine are only as trustworthy as the trust within the team.
- Many checks depend on the design system catalog, which needs someone to maintain it. Without that, the checks all become "don't know".
- There is no second user yet. The proposed claim levels and team sizes are still assumptions, waiting for reports from designers.
