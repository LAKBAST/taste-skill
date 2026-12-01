import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readClientMoments(project = process.cwd()) {
  const file = join(project, '.taste-skill', 'client.json');
  try {
    const client = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!client || typeof client !== 'object' || Array.isArray(client)) throw new Error('expected a JSON object');
    const { moments } = client;
    if (moments === undefined) return [];
    if (!Array.isArray(moments) || moments.some(id => typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) {
      throw new Error('moments must be an array of moment IDs');
    }
    return [...new Set(moments)];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error(`${file}: ${error.message}`);
  }
}
