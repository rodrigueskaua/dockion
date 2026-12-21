# Contributing

Thanks for helping. Small, focused pull requests are the easiest to review.

## Setup

```sh
npm ci
npm run typecheck
npm test
```

Press `F5` in VS Code to open an Extension Development Host.

## Pull requests

- Branch from `main` and open a pull request. `main` is protected.
- CI (`build`) must pass and a maintainer approves before merging.
- Pull requests are squash merged, so the title becomes the commit message.

## Commit messages

Conventional style, one line, in Portuguese or English: `feat:`, `fix:`,
`docs:`, `chore:`, `ci:`, `refactor:`, `test:`.

## Releases

Bump `version` in `package.json`, update `CHANGELOG.md`, merge, then push a tag
`vX.Y.Z`. The publish workflow does the rest.
