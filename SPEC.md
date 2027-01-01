# What it promises, and who tries to break it

Three calls in `contract/any-objections.compact`: `open` makes a table for 3 to 8 people, `sit` puts your key, a proof for it and your card at your seat, face down, and `answer` puts that card in, with a proof that it's the one that was put face down. Everything has to happen before the table's end, eight days at most.

**The promise:** if at least one person objected the result says so. It doesn't say who or how many, as long as at least one other person at the table keeps their mouth shut.

## The attacks

| Attack | What stops it | Tested in |
|---|---|---|
| Sitting down without the link, or in somebody else's seat | the hash of every seat's ticket is stored when the table is made | contract, strangers |
| Answering before everybody sits, or twice | the contract counts the keys and keeps one card per seat | contract, strangers |
| Seeing the other cards first and then changing your own | the card is fixed when you sit down, before anybody's card is in | face-down |
| Finding out what's on a card that lies face down | your secret is in the lock (a Pedersen commitment), and it's another one at every table | face-down |
| Sitting down or answering after the end, or a table that never ends | the contract looks at the chain's clock | face-down |
| The server shows another end | the end is in the link and in the table's name | verdict, liar |
| A key picked so that it cancels out the others | the key has to be made from a secret, inside the proof | contract |
| A card that is neither a yes nor a no | the contract makes both itself and puts down one of them | contract |
| Linking somebody between two tables | the table and the contract are in the key, so it's another key every time | contract |
| Copying a card from another table | the same | strangers |
| The server gives one person made up keys | the number people read out differs. 24 digits, and each try is 100,000 hashes | server-lies |
| The server shows the right keys first, and others when the answer is made | the number is checked on the same data the answer is made from | two-faces |
| The server shows everybody the same false table | every page looks for its own key first, and shows no number when it isn't there | lying-server, liar |
| The server turns a no into a yes | every page knows its own card, checks the proof next to every other card, and there's a result number to compare | last-card, lying-server, liar |
| A guest works with the server, puts their card in last, and the server shows one that cancels out an objection | the proof next to every card. Nobody can make one for a card like that | last-card |
| The guest sees the others and wants another card, and the server shows it | the proof has to fit what the guest put face down, and that's in the number everybody read out | last-card, liar |
| Two guests with keys that cancel out pick the number of their objection last, so that it decides the result | the objection itself is locked in when they sit down | last-card |
| The server hides a key so that the page has nothing to check | no result before every key, card and proof was there and checked | last-card, liar |
| Your card is in, and the server shows your seat empty so you sit down again | a page that sent a card never sits down again | last-card |
| The server swaps somebody's yes for a no | the proof needs the secret behind the key at that seat | last-card |
| The server shows a whole made up table to a browser that has nothing stored | without a key or a card of its own a page shows no result | last-card |
| The server shows a table with fewer seats | the number of seats comes from the link | verdict, liar |
| "That didn't work, try again" | one card for each seat, stored before it's sent, the same for all tabs. On a plain http address a second tab knows nothing about the first and only sees a taken seat | liar, verdict, site |
| A full disk, so the browser takes your seat back right after it said yes | the page waits until it's really written, and sends nothing if it isn't | site |
| The server lies after the card is made, says "didn't work" and watches who sends again | the page remembers the card from the same keys it was made from, and doesn't ask again | two-faces |
| A guest works with the server and sits there with a key that cancels out somebody else's | a proof next to every key, checked by every page before the number and again while the card is made | accomplice |
| The server watches how long the page needs | both cards are worked out every time | accomplice |
| The server sends a changed prover file that only fails for one of the answers | the page has the fingerprint of every file in it | site |
| Changing a card on the way | the proof doesn't fit | site |
| A script reading the secret out of the browser's storage | it's locked with a key the browser doesn't hand out | site |
| The server shows another face down card at your seat | your page checks its own key and its own card first | plain-day |
| Making our server pay for something else | `src/server/rules.ts`: one call, our contract, our three actions, small fee | web, payer |
| Asking our server about other contracts | only the page's own questions, only our contract | indexer |

The liar in `src/test/liar.ts` answers every request with the truth or one of 14 lies, and drives the same code the page runs. One of the tests lets people skip the number on purpose. There the server does read answers, and if it ever stopped doing that the other tests would prove nothing.

## What a crooked server can still do

- It can keep your card back or be slow. It can also show you that your card is in when it isn't, or tell the group that somebody else's is missing. So it can stop a round and blame the wrong person, but it can't change a card.
- It can write down your address and the time, and it knows which seat you are. In 41 yes and 41 no answers neither the time nor the size gave the answer away. That was measured on the first version, with the fast prover on a PC and not in a browser.
- With one guest helping it, only two numbers have to match. By my own estimate that takes about 2 * 10^17 hashes, a few months on one fast graphics card, and a table is open for eight days at most. Somebody with a room full of those cards could do it, so don't use this for anything people would pay to know.
- A guest who changes their own page can put a wrong proof next to their card. Then nobody gets a result, the same as when they leave the card out, and every page says which seat it was. A crooked server can fake that too and blame the wrong person.
- If people skip the number, it can read an answer. One of the tests does exactly that.

## Who learns what

- **Anybody reading the chain:** how many seats a table has, until when it's open, who sat down and answered by seat number, when, and the result. The plan isn't there, only a hash of it with a random part in it.
- **Our server:** the same, plus an internet address for every call. So it knows which seat is which address, and not what they said.
- **The person who made the links:** can sit in every seat. They made the tickets, so look at who is really there.
- **Everybody else at the table together:** what you said. If they all say yes and the result is no, it was you.
- **The last one to put their card in:** the result, a moment before the others. They can't change their card any more, only leave it out, and then there's no result and the page shows whose card is missing.
- **Whoever gives you the page:** could give you a bad one. That's true for any website, and nothing here helps against it.

## What it can't hide

- If you object, you can work out if somebody else did too.
- Everybody sees when you sit down, and you pick your card just before that. If the others sit after a minute and you after a day, they can wonder why. Putting the card in later says nothing, there's nothing left to decide.
- One person who never puts their card in stops the result. When the time is up the table closes and you need a new one.
- Your card and the key to it wait in your browser until the card is in. If it never goes in they stay until you open the page again more than nine days later. It's locked with a key the browser keeps and doesn't hand to any page. Somebody who can use your browser in that time, or who copies its whole profile from your disk, could still get at it. On a plain http address browsers can't lock things, so there you lose your seat if you close the page.

## What isn't solved

- The page reads the chain through our server only. Everything above is there because of that. A second place to read from would be better.
- If people don't read the number out, a crooked server can read answers.
- You can prove how you answered, so it doesn't help somebody who is being forced.
- The chain is Midnight's local one so far. It hasn't been on a public test network, and it hasn't been used by a real group.
- Nobody can change the contract once it's up, not even me. If there's a mistake in it, that means a new one.
