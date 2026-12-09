# Lessons

One line each, newest last. Every Claude session reads this (CLAUDE.md points here). Add a line when a mistake could happen again, and commit it like any other change. These first lines come from earlier prototypes built with this template.

- A check that reads code one line at a time misses a value split over lines; read one declaration or statement at a time, and plant the cases it must catch (multi-line, fallback, inline style) before trusting it.
- A Figma screen starts from the same page in the running prototype, not from another Kit screen: read its frame first (which side menu, which item is active) and name that route as the pattern source.
- A Figma screen is drawn from numbers measured in the running prototype and checked against it afterwards (`npm run figma:measure`, `figma:verify`, `audit:figma-fit`); an audit that compares the Kit only with itself cannot see that the screen is wrong.
- In a Figma master, an NDBX instance nested inside another instance ignores `resize()` and min-size: change its hug sizing and padding instead, and fix a header height by the padding that makes it, never by forcing the height.
- Find a Figma chip by the words in it, never by its colour.
- Anything the Kit cannot hold yet needs a named audit exception with an owner and an end date (`specs.json auditExceptions`) and a task to close it, not a quiet overlay.
- Mock data that only exists for the one demo id makes every other id look broken; seed each screen's data for every record, or derive it.
- The DEV banner is the team's way to switch persona and apply ACs on the deployed link; removing a control from it removes it from the team.
