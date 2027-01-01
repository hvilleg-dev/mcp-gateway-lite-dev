# Contributing to mcp-gateway-lite-dev

**English** · [Español](CONTRIBUTING.es.md)

Thanks for helping. Small, focused pull requests are easiest to review.

```bash
git clone https://github.com/hvilleg-dev/mcp-gateway-lite-dev.git
cd mcp-gateway-lite-dev
npm test
```

There is nothing to install. You need Node.js 18 or newer.

1. Create a branch: `git checkout -b feat/http-transport`.
2. Add a test. `tests/proxy.test.js` runs the real command against the fake server in `tests/fixtures/fake-server.js`.
3. Run `npm test`.
4. Update `CHANGELOG.md` and both READMEs (English and Spanish) when behavior changes.
5. Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(policy): allow tools by server name`.
6. Open a pull request against `master`. CI runs on Linux, Windows and macOS with Node.js 18, 20, 22 and 24.

Please keep the project free of runtime dependencies, and never let a change weaken the default `read-only` mode without a test that shows why.

Please follow the [code of conduct](CODE_OF_CONDUCT.md).
