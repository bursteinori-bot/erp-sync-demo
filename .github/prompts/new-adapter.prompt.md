---
description: Add a read-only fake ERP and adapter
agent: agent
---
Add support for a new ERP named "${input:erpName:the ERP name}" using its field names "${input:fieldNames:the ERP field names}".

1. Read `.github/copilot-instructions.md`, `.github/instructions/`, and the existing fake ERP, adapter, and test files. Follow their patterns.
2. Write a failing test first for mapping the ERP's fields to the common order shape: `docNum`, `customer`, `part`, `quantity`, `dueDate`, `materialAllocated`, `fixturesReady`, `measuringToolsReady`, `programReady`, `drawingApproved`, and `updatedAt`. Check that all five gate fields are booleans and that adapter rows are frozen copies.
3. Run the new test and confirm it fails before implementing the behavior.
4. Add a fake ERP with made-up data and read methods only, then add an adapter that exposes `listOrders({ since })` and returns frozen copies in the common order shape. Do not change the sync or add any ERP write method.
5. Run `npm test` and fix any failures.

Summarize the change in Hebrew.
