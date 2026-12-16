# Game Engine Data

This directory contains shared, relatively stable game configuration data.

## Source of truth

- GitHub is the authoritative source for versioned game-engine data.
- Google Sheets is a backup/snapshot and recovery surface, not a parallel editing source.
- GAS and Vercel must consume the same data contract. Runtime-specific loaders may differ, but schemas and values must not fork.

## Data domains

- `stage/`: Stage definitions, wave configuration, and weighted Arena Type Pools.
- `typechart/`: Type effectiveness chart and related type metadata.
- `schemas/`: JSON Schemas and validation contracts for the data files.

## Rules

1. Preserve stable IDs; do not use display names as primary keys.
2. Every data file must declare a schema/data version.
3. Validate JSON syntax, schema, references and duplicate IDs before accepting changes.
4. Keep runtime secrets and player-specific mutable state out of this directory.
5. Changes are made through branches and reviewed before merging to `main`.
6. Back up the approved GitHub version to Google Sheets after acceptance.
7. Do not connect a data domain to runtime until its current consumers and adapter behavior have been audited.

## Migration status

- Stage: snapshot migrated; weighted Type Pools designed by map theme in `stage/stages.json` v1.1.0. Runtime integration is pending.
- Type Chart: snapshot migrated to `typechart/typechart.json` v1.0.0. Runtime integration is pending.
