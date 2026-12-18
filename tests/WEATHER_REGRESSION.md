# Weather Regression Checks

Run the Weather regression suite from the repository root:

```bash
node tests/WeatherRegression.selftest.cjs
```

The suite parses the GAS/browser engine sources, checks server/client parity for shared Weather logic, verifies the mode-specific environmental damage rates and immunity rules, and executes isolated Arena/RPG/Static/TD weather tick functions with controlled fixtures.

The test does not replace in-game QA. Arena, RPG, Static, TD, and seeded replay scenarios still require a live game session before release.
