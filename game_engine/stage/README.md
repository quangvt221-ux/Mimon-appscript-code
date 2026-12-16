# Stage Data

Target canonical data file: `stages.json`.

This folder is reserved for the shared Stage configuration consumed by GAS and Vercel.

**Migration status: not migrated.** Do not populate this file from assumptions. First inspect the live Google Sheets Stage tab, current `stageList_()` reader, Arena code and all consumers.

The migration must preserve:
- Existing Stage IDs and display names.
- Wave counts, enemy counts and levels.
- Boss configuration.
- Reward fields and difficulty fields.
- Existing defaults and backward-compatible behavior.

After audit, define a versioned JSON schema and add automated validation. Google Sheets will receive a backup snapshot of each accepted version.
