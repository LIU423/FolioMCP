// Runs in a separate, short-lived Node process only for explicit semantic queries.
// Fixed local artifacts, no model hub client, CLI text arguments or persisted vectors.
'use strict';
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const dir = process.argv[2];

function checked(name, digest) {
  const bytes = readFileSync(join(dir, name));
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('artifact mismatch');
  return bytes;
}

function dependency(name, version) {
  const path = join(dir, 'node_modules', name);
  const manifest = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
  if (manifest.name !== name || manifest.version !== version) throw Error('runtime mismatch');
  return require(path);
}

async function start() {
  // ibm-granite/granite-embedding-97m-multilingual-r2 @ d0638e6c9b1f30388df3fd3187951b547c422883
  const model = checked('model_quint8_avx2.onnx', 'a6022dd8220ea6f6595562a1328ee216f4a94faa55362f2f4747c80f1e78772e');
  const config = checked('tokenizer.json', '4f2842d568e2724370aec203652a42ac783c7937f8347a1a2cc7506d71f1582f');
  const { Tokenizer } = dependency('@huggingface/tokenizers', '0.2.0');
  const ort = dependency('onnxruntime-node', '1.23.2');
  const tokenizer = new Tokenizer(JSON.parse(config.toString('utf8')), {});
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ['cpu'], intraOpNumThreads: 2, interOpNumThreads: 1,
  });

  async function encode(text) {
    const { ids } = tokenizer.encode(text);
    // Match the calibrated 256-token budget, retaining the final separator.
    if (ids.length > 256) ids.splice(255, ids.length - 256);
    const tensor = values => new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, ids.length]);
    const out = await session.run({ input_ids: tensor(ids), attention_mask: tensor(ids.map(() => 1)) });
    const vector = out.last_hidden_state.data.slice(0, 384); // CLS, not mean pooling
    const norm = Math.hypot(...vector);
    if (vector.length !== 384 || !Number.isFinite(norm) || !norm) throw Error('invalid embedding');
    return vector.map(x => x / norm);
  }

  // The child is scoped to one vault. Only retain in-memory vectors for the latest batch.
  let cache = new Map();
  return async ({ query, texts }) => {
    const q = await encode(query);
    const next = new Map(), scores = [];
    for (const text of texts) {
      const key = createHash('sha256').update(text).digest('hex');
      const vector = next.get(key) ?? cache.get(key) ?? await encode(text);
      next.set(key, vector);
      scores.push(vector.reduce((sum, value, i) => sum + value * q[i], 0));
    }
    cache = next;
    process.send(scores);
  };
}

let ready;
process.on('disconnect', () => process.exit(0));
process.on('message', input => {
  ready ??= start();
  ready.then(run => run(input)).catch(() => process.exit(1));
});
