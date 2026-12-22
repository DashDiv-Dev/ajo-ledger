# Contributing to ajo-ledger

Thanks for helping build open-source Stellar tooling.

## Setup

Requires Node.js 20+. There are no dependencies to install.

```bash
git clone https://github.com/DashDiv-Dev/ajo-ledger.git
cd ajo-ledger
npm test
```

## Guidelines

- Keep the zero-dependency rule: Node builtins only.
- Every change needs tests (`node:test`); `npm test` must pass.
- Money amounts are integer kobo / decimal strings — never floats.
- Never commit real secret keys, seeds, or personal data in code or fixtures.
- Open an issue before large changes so we can agree on scope.

## Pull requests

Use the PR template, describe what changed and how you tested it, and link the
issue it closes (`Closes #N`).
