# Want to change something?

Go for it, small or big. If it's big, open an issue first so you don't spend a weekend on something I'm already doing.

There's one rule: **bring a test that fails without your fix.** Every hole in here was found with all my tests green, so "works on my machine" doesn't tell me much.

```bash
npm ci
npm run compile
npm run typecheck && npm run test:sim
```

New rule in the contract? Then I want to see somebody trying to break it in the tests. Changed the page? Look at it on a phone size too.

Use AI if you want, but read what it gave you and run it. If I ask why a line is there and the answer is "the AI put it there", I'm closing it.

## The boring bit

What you send stays yours. By sending it you let me use it, change it and publish it as part of this project, also if I change the [licence](LICENSE) one day. Only send what you wrote yourself, or say where it's from. And never put a real seed phrase or key in here, not even "just for a test".

Roast the code as much as you like, just leave the people alone.

Found a way to cheat? Not here, go to [SECURITY.md](SECURITY.md).
