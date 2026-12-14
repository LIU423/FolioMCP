import { fork, type ChildProcess } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// No model, tokenizer or external runtime in the normal dependency graph.
// The runtime directory is a trusted, deliberate host setting, never MCP input.
const workerPath = fileURLToPath(new URL('../plugin/granite.cjs', import.meta.url));
let worker: { process: ChildProcess; root: string; dir: string } | undefined;
let queue = Promise.resolve();
let idle: NodeJS.Timeout | undefined;

function discard() {
  clearTimeout(idle);
  worker?.process.kill();
  worker = undefined;
}

async function score(root: string, dir: string, query: string, texts: string[]) {
  const [base, vault] = await Promise.all([realpath(dir), realpath(root)]);
  const path = relative(vault, base);
  if (!(isAbsolute(path) || path === '..' || path.startsWith('..' + sep))) throw Error('Runtime inside vault');
  clearTimeout(idle);
  if (!worker || worker.root !== vault || worker.dir !== base || !worker.process.connected) {
    discard();
    const child = fork(workerPath, [base], {
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'], cwd: base, execArgv: [],
      env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH },
    });
    // Parent exit closes the IPC channel. A CLI query should not wait for warm cache expiry.
    child.unref();
    worker = { process: child, root: vault, dir: base };
  }
  const child = worker.process;
  return new Promise<number[]>((resolve, reject) => {
    const timer = setTimeout(fail, 20_000);
    function cleanup() {
      clearTimeout(timer);
      child.off('error', fail).off('exit', fail).off('message', done);
    }
    function fail() {
      cleanup();
      discard();
      reject(Error('Local encoder unavailable'));
    }
    function done(scores: unknown) {
      if (!Array.isArray(scores) || scores.length !== texts.length || !scores.every(Number.isFinite)) return fail();
      cleanup();
      idle = setTimeout(discard, 60_000);
      idle.unref();
      resolve(scores);
    }
    child.once('error', fail).once('exit', fail).once('message', done);
    child.send({ query, texts }, error => { if (error) fail(); });
  });
}

export function semanticScores(root: string, query: string, texts: string[]) {
  const dir = process.env.FOLIO_GRANITE_DIR;
  if (!dir || !isAbsolute(dir) || process.arch !== 'x64') return Promise.reject(Error('Not configured'));
  const task = queue.then(() => score(root, dir, query, texts));
  queue = task.then(() => {}, () => {});
  return task;
}
