# Changing something

This app is here so people can learn from it, so the best thing you can send is whatever confused you. If you had to read a line of the contract three times, that line or its comment needs fixing, and you don't need to know Midnight well for that.

For code, start with a test that shows the problem and then fix it, in that order. I trust the test more than the explanation, also when it's my own. These have to pass:

```bash
npm run compile && npm run typecheck && npm run test:sim
```

I want to keep it at three calls and small enough to read in one go, so a new feature probably gets a no from me, even a good one. Ask in an issue before you put time into it.

What you send stays yours, and by sending it you let me use, change and publish it as part of this project, also if the [licence](LICENSE) changes one day. So only send things you wrote, or tell me where they're from, and keep real keys and seed phrases out of it.

A way to cheat goes to [SECURITY.md](SECURITY.md) and not in an issue.
