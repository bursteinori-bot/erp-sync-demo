---
description: Review the current changes before they are pushed
agent: agent
---
Review the uncommitted changes and the last commit in this repository.

1. Read `.github/copilot-instructions.md` first and check every change against its rules.
2. Look for real bugs: broken links or paths, RTL/Hebrew layout issues, secrets or passwords in code, anything that would break the build or the live site.
3. Run `npm test` and report the result.
4. List findings from most to least severe, each with the file and line. Say plainly when nothing is wrong.
5. For HTTP changes, run the real server and check headers with two requests a few seconds apart.

Reply in Hebrew.
