# What it promises, and who tries to break it

Three calls in `contract/any-objections.compact`: `open` makes a table for 3 to 8 people, `sit` puts your key at your seat, `answer` puts your card down.

**The promise:** if at least one person objected the result says so. It doesn't say who or how many, as long as at least one other person at the table keeps their mouth shut.

## The attacks

| Attack | What stops it | Tested in |
|---|---|---|
| Sitting down without the link, or in somebody else's seat | the hash of every seat's ticket is stored when the table is made | contract, strangers |
| Answering before everybody sits, or twice | the contract counts the keys and keeps one card per seat | contract, strangers |
| A key picked so that it cancels out the others | the key has to be made from a secret, inside the proof | contract |
| A card that is neither a yes nor a no | the contract makes both itself and puts down one of them | contract |
| Linking somebody between two tables | the table and the contract are in the key, so it's another key every time | contract |
| Copying a card from another table | the same | strangers |
| The server gives one person made up keys | the number people read out differs | server-lies |
| The server shows the right keys first, and others when the answer is made | the number is checked on the same data the answer is made from | two-faces |
| The server shows everybody the same false table | every page looks for its own key first, and shows no number when it isn't there | lying-server, liar |
| The server turns a no into a yes | every page knows its own card, and there's a result number to compare | lying-server, liar |
| The server shows a table with fewer seats | the number of seats comes from the link | verdict, liar |
| "That didn't work, try again" | one card for each seat, stored before it's sent, the same for all tabs | liar, site |
| Changing a card on the way | the proof doesn't fit | site |
| Copying the secret out of the browser's storage | it's locked with a key the browser doesn't hand out | site |
| Making our server pay for something else | `src/server/rules.ts`: one call, our contract, our three actions, small fee | web, payer |
| Asking our server about other contracts | only the page's own questions, only our contract | indexer |

The liar in `src/test/liar.ts` answers every request with the truth or one of 12 lies, and drives the same code the page runs. One of the tests lets people skip the number on purpose. There the server does read answers, and if it ever stopped doing that the other tests would prove nothing.

## What a crooked server can still do

- It can keep your card back or be slow. You see that the card isn't there, so it can stop the round, but not change it.
- It can write down your address and the time, and it knows which seat you are. In 41 yes and 41 no answers neither the time nor the size gave the answer away. That was measured with the fast prover on a PC, not in a browser.
- If people skip the number, it can read an answer. One of the tests does exactly that.

## Who learns what

- **Anybody reading the chain:** how many seats a table has, who sat down and answered by seat number, when, and the result. The plan isn't there, only a hash of it with a random part in it.
- **Our server:** the same, plus an internet address for every call. So it knows which seat is which address, and not what they said.
- **The person who made the links:** can sit in every seat. They made the tickets, so look at who is really there.
- **Everybody else at the table together:** what you said. If they all say yes and the result is no, it was you.
- **The last one to answer:** the result before they put their card down.
- **Whoever gives you the page:** could give you a bad one. That's true for any website, and nothing here helps against it.

## What it can't hide

- If you object, you can work out if somebody else did too.
- Everybody sees when each card goes down. If you need an hour and the others need a minute, that says something.
- One person who never answers holds up the result.
- The key to your answer waits in your browser until you've answered. It's locked so nobody can copy it, but somebody who can use your browser in that time could answer for you. On a plain http address browsers can't lock things, so there you lose your seat if you close the page.

## What isn't solved

- The page reads the chain through our server only. Everything above is there because of that. A second place to read from would be better.
- If people don't read the number out, a crooked server can read answers.
- You can prove how you answered, so it doesn't help somebody who is being forced.
- The chain is Midnight's local one so far. It hasn't been on a public test network, and it hasn't been used by a real group.
- Nobody can change the contract once it's up, not even me. If there's a mistake in it, that means a new one.
