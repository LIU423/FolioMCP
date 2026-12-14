import { createFolioServer } from '../src/server.js';

const folio = await createFolioServer(process.argv[2]);
console.log(folio.previewUrl('coastal-data-engineer'));
process.stdin.resume();
process.stdin.once('end', () => { void folio.close(); });
