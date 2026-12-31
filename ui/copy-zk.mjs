// Puts the files a visitor's browser needs to make its proofs next to the page.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Zkir } from '@midnightntwrk/zkir-v3';
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), from = at('../contract/managed/any-objections'), to = at('./public/managed/any-objections'), calls = ['open', 'sit', 'answer'];
if (!existsSync(`${from}/keys/answer.prover`)) throw new Error('No proving keys yet. Run: npm run compile');
rmSync(at('./public'), { recursive: true, force: true }); mkdirSync(at('./public/managed/maths'), { recursive: true }); for (const d of ['keys', 'zkir']) mkdirSync(`${to}/${d}`, { recursive: true });
cpSync(`${from}/compiler`, `${to}/compiler`, { recursive: true });
for (const c of calls) {
  for (const f of [`keys/${c}.prover`, `keys/${c}.verifier`, `zkir/${c}.bzkir`]) copyFileSync(`${from}/${f}`, `${to}/${f}`);
  const k = Zkir.deserialize(readFileSync(`${from}/zkir/${c}.bzkir`)).getK(), maths = `${homedir()}/.cache/midnight/zk-params/bls_midnight_2p${k}`;
  if (!existsSync(maths)) throw new Error(`The public maths file for size ${k} is missing: ${maths}. The Compact compiler downloads it`);
  copyFileSync(maths, at(`./public/managed/maths/${k}`)); console.log(`${c}: size ${k}`);
}
