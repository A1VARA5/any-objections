# Any objections?

[![checks](https://github.com/A1VARA5/any-objections/actions/workflows/checks.yml/badge.svg)](https://github.com/A1VARA5/any-objections/actions/workflows/checks.yml)
[![built on Midnight](https://img.shields.io/badge/built%20on-Midnight-6f42c1)](https://midnight.network)
[![Compact 0.37.0](https://img.shields.io/badge/Compact-0.37.0-6f42c1)](https://docs.midnight.network)
[![a test app break it](https://img.shields.io/badge/a%20test%20app-break%20it-d29922)](SECURITY.md)
[![audited not yet](https://img.shields.io/badge/audited-not%20yet-d29922)](SPEC.md)
[![licence ask before you copy](https://img.shields.io/badge/licence-ask%20before%20you%20copy-d29922)](LICENSE)

So you ask your group something, like "Sam joins the band" or "we move practice to Sunday", and one no is enough to stop it. Nobody finds out whose no it was, and that includes the person who asked and me running the website. It's for 3 to 8 people, everybody gets their own link, and nobody needs a wallet or an account.

**It's a test app I made to learn [Midnight](https://midnight.network). It has only run on a private chain on my own computer and nobody outside has checked it, so please don't decide anything serious with it.**

![Five seats round a table, a 16 digit number to read out, and two cards: fine by me, or I object](docs/cards.png)

And when somebody says no, this is all you get, also if it was three of them:

![Somebody objects. It doesn't say who, or how many](docs/somebody-objects.png)

## How it works

1. Everybody sits down first. Your browser makes a secret, keeps it, and puts a public key on the chain.
2. When all seats are taken the page shows a 16 digit number made from all those keys. You read it out in your group. If somebody has another one, nobody answers.
3. Everybody puts one card down. On the chain a card is a point on a curve, and a yes and a no look the same.
4. If all of you were fine with it, the points add up to nothing. With one objection they don't, and that's really the whole result.

The trick is that a yes is made from your secret and everybody else's keys, so when you add up all the yes cards they cancel each other out. A no is just a random looking point, so the sum is off and you can't tell which card did it. I didn't invent that, it's the anonymous veto from Hao and Zielinski, 2006, I just think it's a really cool one.

And I use a blockchain here because without one somebody could put down a broken card, or two cards, and the group would never know why the result is wrong. Here every card comes with a proof that it's a real yes or a real no, without saying which. This is the part of the contract that does it, a bit shortened:

```
const quiet = ecMul(base, x);                        // cancels out with everybody else's
const loud  = ecMulGenerator(objectionScalar(...));  // a random looking point
answers.lookup(id).insert(at, disclose(objects() ? loud : quiet));
```

Both get worked out every time, so a no doesn't take longer than a yes and nobody can tell from that.

My server pays the fees and passes on what's on the chain. It never gets your secret, and it can't read your answer as long as you all read that number out.

## Stuff that went wrong, so you can skip it

**Everybody reads out the same number, and it's still a lie.** I was sure that number was enough, but if the server shows everybody the same false table with only your key real in it, all the numbers match and it can read your answer. So now every page also looks for its own key before it shows a number at all.

**A no turned into a yes.** The server only has to swap one card for the right point, the sum is nothing again and the page says "Nobody objects". But your page knows which card it sent, so now it looks for that exact one.

**"That didn't work" is an attack.** The server says your card didn't arrive, so you think about it again and pick the other one, and now it has seen two different cards from you and knows you changed your mind. So once a card has left your browser that's the only one it will ever send, also from a second tab with the same link.

**A table for five with three seats.** This one came out when I let a server lie at random, 12 kinds of lies, different for every person and every request, hundreds of rounds. It just left people out, and my page happily showed a result without them. The number of seats was in the link the whole time and I never compared it, so yeah, that one is on me.

**My secret was lying around.** The key to your answer was in plain localStorage, so anybody with a minute at your computer could copy it. Now it's locked with a key the browser won't hand out.

## What stays visible
- Who has a seat and who has answered, by seat number. Not what they answered.
- The number of seats, and when everything happened. The plan itself never leaves your browser, only a hash of it.

## What it can't do
- If everybody else gets together and says they were fine with it, they know it was you.
- If you object, you can work out whether somebody else objected too.
- Everybody sees when each card goes down. If you need an hour to think and the others a minute, that says something.
- One person who never answers holds up the result. The last one can work it out before putting their card down.
- Somebody can prove how they answered, if they want to or are made to. Your page forgets the key once it sees your answer on the chain, so leave it open until then.
- Between sitting down and answering, the key to your answer waits in your browser. It's locked, so nobody can just read or copy it out of there. Somebody who can use your browser in that time still could.
- On a plain http address, like your own Wi-Fi, browsers can't lock things. Then the key only stays in memory, and if you close the page you lose the seat.
- Whoever makes the links could sit in the other seats. Everybody has to see that their friends are really there.
- The page comes from our server. A crooked server could send a crooked page, and then nothing here helps.

## What a crooked server can and can't do
| It tries | What happens |
|---|---|
| To show you a table with fewer seats, where the missing one is you | The number of seats is in your link, so your page says something is wrong |
| To hand you made up keys, so your answer can be read | The 16 digit number on your screen isn't the one your friends have. That's why you read it out. Skip that and the attack works, I tested it |
| To show the right keys first and other ones when you answer | Your browser makes the answer only from the keys the number was made from, and says so when they change |
| To change your answer on the way | The proof doesn't fit any more, the chain refuses it |
| To show everybody the same list, with only your key real | All numbers agree, so reading them out doesn't help. But every page looks for its own key first. The others get a warning instead of a number, and then nobody should answer |
| To show "Nobody objects" when somebody did | It has to swap a card for that. Every page knows its own card and says so when it's another one. And there's a result number to compare, in case only some people get the lie. The one who objected doesn't have to say a word |
| To show a card at your seat before you put one down | Your page knows it didn't send one and says so |
| To say "that didn't work" and hope you change your mind | Once a card has left, your page only sends that same one again |
| To keep your card back, or be slow | You see that it isn't there. It can stop the round, not change it |
| To write down your address and the time | It can, and it knows which seat you are. It still doesn't know your answer. In 41 yes and 41 no answers neither time nor size gave it away, measured with the fast prover on a PC and not in a browser |


## Break it

```bash
compact update 0.37.0
git clone https://github.com/A1VARA5/any-objections
cd any-objections
npm ci
npm run compile
npm run typecheck && npm run test:sim
```

You need Linux, or Ubuntu on Windows, with Node 22 and Midnight's [Compact tools](https://docs.midnight.network/getting-started/installation). No blockchain needed for that part. If you want the lying server to go on for longer, `LIAR_TIMES=20 npx vitest run src/test/liar`.

To play with it you need Docker as well:

```bash
docker compose up -d --wait
npx vite-node scripts/wait-for-dust.ts
npm run site
npm start
```

Then it's on http://127.0.0.1:8083. I didn't test those four lines on a clean computer, I run the same thing in closed containers, so if something doesn't work on your side just tell me.

`npm audit` complains about 14 things, all of them moderate, and most come in with Midnight's own packages. Don't run `npm audit fix --force`, it puts really old Midnight packages in.

## Where to look

| | |
|---|---|
| `contract/any-objections.compact` | the rules, start here, it's three calls |
| `contract/index.ts` | the number you read out, and how a page finds its own key and card |
| `ui/src/guest.ts` | what one person's page believes, keeps and sends |
| `ui/src/vault.ts` | where your secret waits |
| `src/server/payer.ts` | pays the fees |
| `src/test/liar.ts` | the lying server |
| `src/test/lying-server.sim.test.ts` | one lie for everybody |
| `src/test/site.test.ts` | five browsers on a real local chain |

All the attacks and what stops them are in [SPEC.md](SPEC.md).

## Can you use it?

Read it, run it, attack it, learn from it, you don't have to ask for any of that. Copying it into your own project, putting it up somewhere else or handing it in as yours needs my written yes first, so message me and tell me what for. It's one page: [LICENSE](LICENSE).

Found a way to see who objected? [Tell me here](SECURITY.md), please. Want to change something? [Read this first](CONTRIBUTING.md). And [don't be a dick](CODE_OF_CONDUCT.md).

If you want a bigger one to read after this, [Group Pass](https://github.com/A1VARA5/group-pass) does check ins and votes for a whole group.

MANIFESTA: [@MAN1FE5TA on X](https://x.com/MAN1FE5TA), [@sh1nz0u on Telegram](https://t.me/sh1nz0u), `aivara5` on Discord.
