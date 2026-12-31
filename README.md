# Any objections?

[![checks](https://github.com/A1VARA5/any-objections/actions/workflows/checks.yml/badge.svg)](https://github.com/A1VARA5/any-objections/actions/workflows/checks.yml)
[![Compact 0.37.0](https://img.shields.io/badge/Compact-0.37.0-6f42c1)](https://docs.midnight.network)
[![licence ask before you copy](https://img.shields.io/badge/licence-ask%20before%20you%20copy-d29922)](LICENSE)

I like this one because it's a decent app to learn Midnight with, and it works. The whole contract is three calls, so you can read all of it in one go and still see the things that make Midnight different: secrets that stay in your browser, proofs, and a chain where everybody sees everything except the part that matters.

What it does: somebody in the group chat says "Sam joins the band" and everybody goes "yeah fine", and one person isn't fine with it but doesn't want to be the one who says it. Here that person can say no. The plan is off, and nobody finds out who it was or if it was one person or three.

It's for 3 to 8 people with a link each, no wallet and no account. It's a test app, it has only run on a private chain on my own computer and nobody has audited it, so use it to learn and not to decide who gets kicked out of the flat.

## One round, with the code

I shortened the code a bit, the real one is in [any-objections.compact](contract/any-objections.compact).

### Somebody makes the table

You write the plan, pick how many people and how long it stays open, and you get one link for each of them. The plan never goes on the chain, only a hash of it does. In every link there's a ticket, and the chain only gets the hash of that one too.

### Everybody sits down with a card

![An empty table, and two cards to pick from: fine by me, or I object](docs/cards.png)

You pick "fine by me" or "I object" right when you sit down, and the card lies there face down.

```
const mine = disclose(ticketHash(ticket()));
// is this the ticket for this seat? if not, stop here
const s = secret();
keys.lookup(id).insert(at, disclose(ecMulGenerator(keyScalar(s, ...))));
hidden.lookup(id).insert(at, disclose(faceDown(s, ..., objects())));
```

`ticket()`, `secret()` and `objects()` are witnesses, so they come from your browser and never leave it. The contract can't trust them, because anybody can rewrite their own browser, so it has to check them. `disclose()` is you saying "yes, I know this becomes public", and the compiler doesn't let you forget it.

`faceDown` locks your answer up with your secret, so nobody can see what's on the card and you can't swap it later. In my first version you answered after everybody sat down, and then the last person could look at the result and change their mind.

### You read a number out

![Five people at a table with a card face down in front of each, and a 24 digit number to read out](docs/number.png)

When everybody sits, the page turns all the keys and all the face down cards into a 24 digit number and you read it out in your group. The page hears about the chain from my server, and if my server gave you made up ones your number would be a different one than your friends have. If that happens nobody should answer.

### Everybody puts their card in

```
assert(disclose(faceDown(s, ..., no) == hidden.lookup(id).lookup(at)), "This is not the card you sat down with");
const quiet = ecMul(base, x);                        // fine by me
const loud  = ecMulGenerator(objectionScalar(...));  // I object
const card  = disclose(no ? loud : quiet);
answers.lookup(id).insert(at, card);
```

This is the nice part. `base` is made from everybody else's keys, so if you add up all the "fine by me" cards they cancel each other out and nothing is left. An objection is a random looking point that doesn't cancel out with anything. From the outside the two look the same, and your browser sends a proof that it's a real card without saying which one.

The maths isn't mine, it's from Hao and Zielinski, 2006. What Midnight adds is that proof, because without it somebody could put down a broken card and the group would never know why the result is wrong.

### The result

![Somebody objects. It doesn't say who, or how many](docs/somebody-objects.png)

If nothing is left, nobody objected. If something is left, somebody did, and that's all there is to know. You can change the plan and ask again. If somebody never comes back the table closes when the time is up, there's no result, and the page shows whose card is missing.

## Things I got wrong

I thought reading the number out was enough. It isn't, because the server can show the same false keys to everybody, and then all your numbers match and it can still read one person's answer. So every page also looks for its own key first, and if it isn't there you get a warning and no number.

The other one was the page being too nice. The server says "that didn't work", you think about it again and pick the other card, and now it has seen both and knows you changed your mind. So your browser only ever sends the first card you picked, also when you open the link in a second tab.

The third one is the worst, because it was already in the public version and all my tests were green. After the page made your card it asked the server for the table one more time, only to remember which card was yours. If the server lied right there and then said "that didn't work", somebody who objected could send again and somebody who was fine with it couldn't, so it could read the answer from that. Now the page remembers the card it really made and doesn't ask again.

When I had fixed that, a "no" took a tenth of the time of a "fine by me", because the page only worked out the card it needed. So now it always works out both.

And then there's the friend who works for the server. They read out the right number, so nobody notices anything, but the server shows a key at their seat that cancels out somebody else's, and with a key like that it can read a card. The chain would never take that key, but your page only sees the chain through the server. So now there's a proof next to every key that somebody really knows the secret behind it, and your page checks all of them before it shows you a number.

That friend had two more tricks. The number was 16 digits, and with their help the server only has to make two other numbers match, which I think takes minutes on a good graphics card. It's 24 digits now. And they could put their card in last, and the server would show everybody a card that cancels out the objection, so your screen says "Nobody objects" and the only one who knows it's wrong is the one who objected. Now there's a proof next to every card that it's the same one that was put face down at that seat, and your page only shows a result when all of them fit. The face down cards are in the number you read out too, so from then on nobody can swap anything, not even the friend their own card.

If you build anything on Midnight where the page reads the chain through your own server, check all of those in your app as well. There are more of them in [SPEC.md](SPEC.md), with the test for each one. A good one to read is [liar.ts](src/test/liar.ts), a server that lies at random in 14 different ways, and it found a hole that I missed.

## Before you use it with friends

- Check who's really sitting there. Whoever makes the links could take all the seats.
- If everybody else gets together and compares, they can work out that it was you. Every secret vote has that problem.
- It's a test app, so keep it to things that don't matter much.

The full list of what it does and doesn't hide is in [SPEC.md](SPEC.md#what-it-cant-hide).

## Run it

You need Linux, or Ubuntu on Windows, with Node 22 and Midnight's [Compact tools](https://docs.midnight.network/getting-started/installation).

```bash
compact update 0.37.0
git clone https://github.com/A1VARA5/any-objections
cd any-objections
npm ci
npm run compile
npm run typecheck && npm run test:sim
```

That's the contract and all the quick tests, without a blockchain. A good way to learn is to take one `assert` out of the contract, compile again with `npm run compile:fast` and see which test starts screaming.

To play with it in your browser you need Docker too:

```bash
docker compose up -d --wait
npx vite-node scripts/wait-for-dust.ts
npm run site
npm start
```

Then open http://127.0.0.1:8083. I run the same thing in closed containers and didn't try those four lines on a clean computer, so if something doesn't work just tell me.

`npm audit` complains about 20 things, none of them high, and most come in with Midnight's own packages. Leave `npm audit fix --force` alone, it puts really old Midnight packages in.

When you're done with this one, [Group Pass](https://github.com/A1VARA5/group-pass) is the bigger one, with members, check ins and votes.

## Using it, and telling me stuff

You can read it, run it and learn from it as much as you want. If you want to copy it into your own project, ask me first, the [licence](LICENSE) says how. If you find a way to see who objected, [please tell me](SECURITY.md) before you post it, and if you want to fix something, [here's how](CONTRIBUTING.md).

I'm MANIFESTA, [@MAN1FE5TA on X](https://x.com/MAN1FE5TA), [@sh1nz0u on Telegram](https://t.me/sh1nz0u) and `aivara5` on Discord.
