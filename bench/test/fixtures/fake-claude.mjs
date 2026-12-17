// Stand-in for `claude -p` in tests: writes rule-breaking code unless the arm has a .rules marker,
// and removes the break when the prompt is review feedback. Prints a result JSON like Claude Code does.
import fs from 'node:fs';
if (process.argv.includes('--version')) { console.log('9.9.9 (Fake Code)'); process.exit(0); }
const prompt = process.argv[process.argv.indexOf('-p') + 1];
const fix = /Code review/.test(prompt);
const file = 'src.ts';
let text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
if (fix) text = text.replaceAll('BAD', 'GOOD');
else text += fs.existsSync('.rules') ? 'export const added = GOOD;\n' : 'export const added = BAD;\n';
fs.writeFileSync(file, text);
// FAKE_SEEN: one line per session with what it started from (ignored files left over, isolation), then leaves build output
if (process.env.FAKE_SEEN) {
  fs.appendFileSync(process.env.FAKE_SEEN, JSON.stringify({ leftover: fs.existsSync('build.out'), kept: fs.existsSync('deps/x'), configDir: process.env.CLAUDE_CONFIG_DIR ?? null, home: process.env.HOME,
    noMemory: process.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY === '1', strictMcp: process.argv.includes('--strict-mcp-config') }) + '\n');
  fs.writeFileSync('build.out', 'stale');
}
// FAKE_REVIEW: log like a Stop hook of an arm does
if (process.env.FAKE_REVIEW) fs.appendFileSync(`${process.env.BENCH_SESSION_OUT}.review.jsonl`, `${JSON.stringify({ session: process.env.BENCH_SESSION })}\n`);
if (!fix && process.env.FAKE_HANG === '1') setInterval(() => {}, 1000); // a runaway session: never ends by itself
else if (process.env.FAKE_LIMIT === '1') console.log(JSON.stringify({ is_error: true, subtype: 'success', result: "You've hit your 5-hour limit · resets 11:30am (Europe/Berlin)", num_turns: 1, total_cost_usd: 0 }));
else console.log(JSON.stringify({ is_error: fix && process.env.FAKE_FIX_ERROR === '1', total_cost_usd: fix ? 0.05 : 0.1, num_turns: fix ? 2 : 3,
  usage: { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 } }));
