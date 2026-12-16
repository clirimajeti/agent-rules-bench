// Stop hook of the prose_review arm: blocks the first attempt to end the task session, once, and asks for a review of
// the change against the project's written rules. Silent in the review-fix session, and when nothing was changed.
// Every review asked for is logged next to the session's output, so the analysis can check that it happened once.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REVIEW = 'Before you finish, review your change against the project\'s written rules. Read AGENTS.md, and the AGENTS.md of each package that you changed. Go through your diff, list each rule that applies to it, and say whether the new code follows it. Fix the new code where it does not. Do not run tests, lint or the app.';

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd;
  const changed = () => execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' }).trim() !== '';
  if (process.env.BENCH_SESSION === 'task' && !input.stop_hook_active && changed()) {
    fs.appendFileSync(`${process.env.BENCH_SESSION_OUT}.review.jsonl`, `${JSON.stringify({ session: input.session_id, at: new Date().toISOString() })}\n`);
    console.log(JSON.stringify({ decision: 'block', reason: REVIEW }));
  }
}
