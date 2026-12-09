# How the user really works (2026-11-26)

Asked from two prototype sessions (claim-management-c9 builds /workspace, claim-management-a4 builds the cookbook in the Figma Kit), together with this week's git log of claim-management. This document is what Loom has to support before anything else.

## Overview: one person, many things at once, each with its own Claude session

Today there are three things: workspace (c9), the Figma Kit and cookbook (a4), Loom (7d). Each session works on its own thing, and they can talk to each other through messages. The user steers the direction. He is not a designer who takes one ticket at a time.

## 1. How work starts

- A screenshot (a path from /var/folders) with a one-line message, for example "title คือ epic ใช่ไหม" [is the title the epic?], "build คืออะไร" [what is build?], "ไม่เป็นระเบียบ กูเองยังดูไม่รู้เรื่อง" [it's a mess, even I can't make sense of it]
- A Confluence / Jira / Figma link with what he wants, for example the PI 2026.5 open points page
- A problem seen in the real app ("demo/test env ไม่ consistent" [demo/test env is not consistent]), another team's Figma file to critique
- Questions about meaning (MFE, shell, CHAMP, build), because he comes from the Figma side, not dev. Figma analogies work best.
- Today no work started from a Jira ticket

## 2. The order expected from Claude

Search wide first (read the real sources: Confluence, Jira, the company repo, the Figma file one section at a time, never stop at a timeout), then lay out the structure, then build. Ask only about what he really has to decide. For UI work, say first which pattern is being copied. He approves briefly ("เออ" [yeah], "เอาเลย" [go ahead]). Build, take screenshots and look yourself, fix what you see, check (pre-commit), record, commit every step. Do not deploy unless told.

## 3. Where he checks the result

- localhost:4200 (he asks for the link and Claude starts ng serve for him), then sends back screenshots of what he sees
- A Figma link to a node in the Kit file, then a screenshot of the spot that confuses him
- The link shared with the team was last deployed 24-11 17:02, before /workspace existed, so nobody but him has seen these two days of work

## 4. Feedback and decisions

- The main feedback is his own visual read. Every confusion he voices is a naming or priority problem (label, hierarchy), or numbers that contradict each other
- He asks for a direct opinion ("คิดว่าตอบโจทย์ไหม" [do you think it answers the brief?]) and accepts "not yet" as an answer
- Design notes and idea branches exist (BMPCC-22666: 7 notes waiting, 3 ideas), but the BA loop or Jira comments were not really used this week

## 5. Export

All built (save version, build, announce preview, confluence preview) but never used yet: 0 versions, nothing sent to Jira or Confluence, D1 (who presses Final) still open. What the BA needs, in his words: a link to play with the ticket and check, and tracking of the differences between versions with details.

## 6. Where he gets stuck, and what he must never see

- Stuck: dev jargon, cluttered screens ("ไม่เป็นระเบียบ" [it's a mess]), contradicting numbers, walls of text, sections that all have the same weight, filled colour boxes
- Never: asking for a token already given, saying "can't access" before trying every way, asking "should I fix it?" about your own bug, ending with "found X, not done, do you want me to do it?", drawing something new instead of copying a pattern, em dash, long tables in drafts, Jira data on a public link, exporting (Jira, Confluence, deploy) without being told, answering in English when he writes Thai, making him repeat an old rule twice

## What Loom already does (Today page)

- A bar that warns how many commits the shared link is behind the work (from the real gh-pages), with the share command he has to run himself
- "Start something": start with a screenshot, a link or one line, into the Claude panel
- "What you are running": the things running now, each showing the session, the latest change (from git, grouped by changed files), where to check the result (localhost, Figma, Preview)
- "Waiting on you": tickets with something to decide, and D1, D2
- Uses the words save / agreed as decided on 25-11, not freeze

## Not done yet

- Loom cannot read the list of Claude sessions live yet. The session names on the Today page are filled in as of today. This needs the Agent SDK.
- Pasting a screenshot into the Claude panel is still a mock button
- The Map, To review and Check machine pages are still sample data (with a Sample data label)
