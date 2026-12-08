---
name: pre-push-check
description: Checks a change before it is pushed to main - build, secrets, and the repository's own rules. Use before any commit or push to main.
---
# Pre-push check

Run these steps in order and stop at the first failure:

1. `git status` and `git diff --stat` - make sure only the intended files changed.
2. Search the diff for secrets: passwords, tokens, API keys, `.env` values. None may be committed.
3. Run `npm test`. All tests must pass.
4. Re-read the "Rules" section of `.github/copilot-instructions.md` and confirm the change follows each rule.
5. Report in Hebrew: what was checked, what passed, and anything that needs Ori's decision.

Work on a branch and open a pull request. Ori merges.
