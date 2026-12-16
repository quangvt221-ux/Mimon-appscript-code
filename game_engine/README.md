# Game Engine Data

This directory contains shared, relatively stable game configuration data.

## Source of truth

- GitHub is the authoritative source for versioned game-engine data.
- Google Sheets is a backup/snapshot and recovery surface, not a parallel editing source.
- GAS and Vercel must consume the same data contract. Runtime-specific loaders may differ, but schemas and values must not fork.

## Data domains

- `stage/`: Stage definitions, wave composition and associated Arena pools.
- `typechart/`: Type effectiveness chart and related type metadata.
- `schemas/`: JSON Schemas and validation contracts for the data files.

## Rules

1. Preserve stable IDs; do not use display names as primary keys.
2. Every data file must declare a schema/data version.
3. Validate JSON syntax, schema, references and duplicate IDs before accepting changes.
4. Keep runtime secrets and player-specific mutable state out of this directory.
5. Changes are made through branches and reviewed before merging to `main`.
6. Back up the approved GitHub version to Google Sheets after acceptance.
7. Do not migrate a data domain until its current source, columns, defaults and consumers have been audited.

## Migration status

- Stage: planned; current source and schema must be audited before data is copied.
- Type Chart: planned; current source and schema must be audited before data is copied.
