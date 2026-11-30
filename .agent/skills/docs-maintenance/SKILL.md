---
name: docs-maintenance
description: Keep specs/sfn-educator.spec.md, README.md, and CHANGELOG.md synchronized with code changes.
---

# Documentation Maintenance Skill

When modifying API contracts, UI features, environment variables, or deployment configuration:

1. **Verify Spec Alignment:** Update `specs/sfn-educator.spec.md` YAML blocks and Gherkin scenarios so documentation never drifts from code.
2. **Update README.md:** Ensure setup commands, environment variables, and architecture diagrams reflect the current state.
3. **Update CHANGELOG.md:** Add an entry under `## [Unreleased]` following Keep a Changelog format (`Added`, `Changed`, `Fixed`, `Security`).
4. **Verify Links & Commands:** Run `npm test` and `npm run build` after changes to confirm documented commands succeed.
