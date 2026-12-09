# Loom technique cards: format and first 10 (draft)

A technique card is the unit of what Loom knows. It describes a situation and what works, never a person. Cards are retrieved when their `applies_when` matches the task, so a card without a trigger is dead weight.

## Format

```
id:            short-kebab-slug
title:         one line, what to do or avoid
applies_when:  the situation that should pull this card in (words a task would contain)
mistake:       what went wrong or what is tempting
what_works:    what to do instead
why:           the mechanism, so it can be judged in a new case
scope:         portable | system:<NDBX|A1|...> | project
evidence:      measured | read | stated | inferred, plus source (file or commit)
cost_seen:     what it cost when it happened, if known, else unknown
enforced_by:   an audit or check that catches it, or none
status:        draft | confirmed (seen twice or confirmed by a second designer)
revisit:       a date or a trigger, e.g. "when NDBX 22 reaches production"
```

Rules for the library:
1. One incident makes a `draft`. It becomes `confirmed` only when it repeats or a second designer confirms it.
2. Every card has a `revisit`. A card past its date is hidden from retrieval until someone re-confirms it.
3. A card whose `enforced_by` is a real audit is also tested by replaying its incident (see "Replay" below).
4. No names, no ticket text, no claim data.

## Replay (how a card is proven useful)
Take the situation from `mistake`, give Loom the task without the card and then with it, and compare rework rounds. If the card does not reduce rework, cut it.

## First 10 cards (from this repo; all `draft` until a second designer confirms)

```
id:            nxlayout-inline-padding
title:         Wrap an [nxLayout] host before adding padding to it
applies_when:  layout, spacing or padding change on an NDBX layout container
mistake:       tweaking padding values on the element that carries [nxLayout]
what_works:    put the padding on an outer div; check Computed styles first
why:           [nxLayout] writes inline padding on its host and wins over any stylesheet
scope:         system:NDBX
evidence:      read, .claude/PRE_BUILD.md (4+ rounds spent), CLAUDE.md
cost_seen:     4+ rounds of tweaks that never applied
enforced_by:   none (checklist only)
status:        draft
revisit:       when NDBX is upgraded

id:            text-02-is-white
title:         Never use --text-02 for text on a light background
applies_when:  choosing a text colour token
mistake:       reading text-02 as "secondary text"
what_works:    --text-01, or the project token --text-muted
why:           in NDBX --text-02 is #ffffff, and NxExpertModule re-asserts it at runtime
scope:         system:NDBX
evidence:      read, CLAUDE.md (Critical Token Traps)
cost_seen:     unknown
enforced_by:   audit:theme (partly)
status:        draft
revisit:       when NDBX is upgraded

id:            negative-is-white
title:         --negative is inverse text, never an error red
applies_when:  styling an error or danger state
mistake:       using --negative because the name sounds like a bad state
what_works:    --danger for red text
why:           --negative resolves to white
scope:         system:NDBX
evidence:      read, CLAUDE.md
cost_seen:     unknown
enforced_by:   none
status:        draft
revisit:       when NDBX is upgraded

id:            read-before-inventing
title:         Name the existing pattern before writing a layout or component
applies_when:  any new component, toolbar, modal, table, form or panel
mistake:       building from memory of how it usually looks
what_works:    answer the pre-build checklist, naming the blessed file and line being copied
why:           the toolbar alignment took 3 rounds because no existing pattern was read
scope:         portable
evidence:      read, .claude/PRE_BUILD.md (toolbar incident)
cost_seen:     3 rounds on one alignment
enforced_by:   none (the user can interrupt with "blessed?")
status:        draft
revisit:       2027-02-25

id:            mock-data-edit-stales-acs
title:         Run the AC logic audit after any mock data edit
applies_when:  editing core/mock/data/** or renumbering mock records
mistake:       trusting a green build and a visual check
what_works:    run audit:ac-logic before committing
why:           ticket ACs assert counts against that data and go stale silently
scope:         project
evidence:      read, .claude/POST_BUILD.md and CONVERSIONS.md (closedSections, 2026-08-06)
cost_seen:     every AC's expected counts wrong with no compile-time or visual signal
enforced_by:   audit:ac-logic
status:        draft
revisit:       when the ticket schema changes

id:            dont-remove-the-only-switch
title:         Before moving a control, check the deployed build still offers it
applies_when:  removing or relocating anything that lives in a dev-only banner or panel
mistake:       assuming the dev banner is available to everyone
what_works:    ask "can the team still do this on the deployed link?" and run verify:live after deploy
why:           the deployed build has the dev banner off
scope:         project
evidence:      read, CLAUDE.md RULE 1 (persona strip removed 2026-11-23, user switching lost for 10 days)
cost_seen:     10 days without user switching
enforced_by:   verify:live (after the fact)
status:        draft
revisit:       when the deploy setup changes

id:            theme-switch-repaint-is-not-a-layout
title:         A theme switch that only repaints the old layout is not an A1 version
applies_when:  adding or reviewing an A1 variant of a screen
mistake:       swapping tokens and calling it done
what_works:    build the A1 layout from A1 components, with assumptions numbered
why:           the compact theme left sizes at spacious values until the sizes were remapped, so screens looked identical
scope:         system:A1
evidence:      read, git commits d513ba99 and 5e2b5876
cost_seen:     A1 compact looked the same as A1 pure on every real page
enforced_by:   none
status:        draft
revisit:       when A1 leaves beta

id:            capture-is-not-a-build
title:         Treat a code-to-Figma capture as reference, not as the deliverable
applies_when:  pushing a prototype page into Figma
mistake:       handing over the capture
what_works:    use it as a visual baseline, build the deliverable from library instances, normalise fonts and icons after any capture
why:           a capture has 0 component instances and 0 variable bindings; fonts and icons break on every run
scope:         portable
evidence:      measured, other session's report 2026-11-25 (0 of 495 nodes are instances; 79% auto layout; 66% meaningful names; 59 of 153 text nodes missing fonts)
cost_seen:     40 blank icons on one page
enforced_by:   scripts/figma-normalize.mjs (repair only)
status:        draft
revisit:       when the official capture tool changes

id:            scope-library-searches
title:         Always scope design-system searches to named libraries
applies_when:  searching a Figma design system for a variable or component
mistake:       an unscoped search
what_works:    pass the library keys of the libraries you mean
why:           an unscoped "primary" returned other teams' libraries
scope:         portable
evidence:      measured, other session's report 2026-11-25
cost_seen:     unknown
enforced_by:   none
status:        draft
revisit:       2027-02-25

id:            one-writer-per-shared-log
title:         Give each person their own log file, not one shared notes file
applies_when:  several people or sessions record decisions in a repo
mistake:       everyone appending to one notes file
what_works:    one file per author or per ticket, merged by a script
why:           the most edited file in 90 days is the shared conversion log (45 commits); with more than one author it becomes the first conflict point
scope:         portable
evidence:      inferred (single-author repo; collision not measured, to be confirmed by the field reports)
cost_seen:     unknown
enforced_by:   none
status:        draft
revisit:       after the first field reports arrive

id:            figma-build-from-catalog
title:         Build Figma screens from a catalog of real components, not from a capture
applies_when:  creating or updating a screen in Figma from the prototype
mistake:       drawing boxes, or handing over a capture
what_works:    keep a generated catalog that maps each code tag to a library component (key, exact variant props, text layer names); build by reading it, refresh it when a new tag appears
why:           the capture had 0 of 495 nodes as instances; the catalog build had 17 of 26 own layers as instances and 4 of 4 fills on a style
scope:         portable (the method); system:NDBX for the catalog contents
evidence:      measured on one section only (Claim overview, General information), docs/figma-library/README.md, commit 7bfc3678; not yet measured on a whole page
cost_seen:     unknown
enforced_by:   scripts/figma-catalog.mjs coverage (flags new tags)
status:        draft
revisit:       after a full-page build

id:            ndbx-expert-not-retail
title:         Use the Expert (briefcase) components, never the Retail ones
applies_when:  picking an NDBX component in Figma
mistake:       taking the first search hit
what_works:    choose the Expert variants because the prototype runs NxExpertModule
why:           Retail form fields are marked "no longer recommended" and look different
scope:         system:NDBX
evidence:      read, docs/figma-library/README.md rule 1
cost_seen:     unknown
enforced_by:   none
status:        draft
revisit:       when NDBX is upgraded

id:            ndbx-colours-are-styles-a1-are-variables
title:         Bind NDBX colours as styles and A1 tokens as variables; NDBX spacing stays raw
applies_when:  setting a fill or a spacing value in Figma
mistake:       looking for variables in NDBX, or leaving A1 spacing as numbers
what_works:    NDBX fill: paint style by name. A1: resolve the variable by name at build time. NDBX spacing: raw px matching the SCSS
why:           NDBX Theme has no spacing tokens and no text styles; A1 Theme has 1,531 variables
scope:         system:NDBX and system:A1
evidence:      measured, docs/figma-library/README.md rules 3 and 4 (corrects an earlier assumption that NDBX uses variables)
cost_seen:     unknown
enforced_by:   none
status:        draft
revisit:       when NDBX or A1 Theme versions change

id:            figma-set-text-on-nested-layer
title:         Set text on the nested layer by name, not through component properties
applies_when:  changing a label or value on a library instance
mistake:       calling setProperties for text
what_works:    find the nested text layer (Label, Value, Message, Headline) and set it; Tag is the exception
why:           most NDBX components expose no TEXT property
scope:         system:NDBX
evidence:      measured, docs/figma-library/README.md rule 5
cost_seen:     unknown
enforced_by:   setText helper in the catalog prelude
status:        draft
revisit:       when NDBX is upgraded

open_gap:      swapping the icon inside a nested instance is not handled yet (an edit link showed the library's default arrow). Not a card until someone solves it.
```
