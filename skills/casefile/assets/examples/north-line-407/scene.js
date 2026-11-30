// The North Line — Case #407 Entry Point
// Loads ./case.json (or explicit ?case= override) and launches the CaseFile 3D harness.

import { createHarness } from 'casefile/templates/board-3d/harness.js';

async function loadManifest() {
  const Q = new URLSearchParams(location.search);
  const url = Q.get('case') || './case.json';
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load case manifest from "${url}" (HTTP ${res.status})`);
  }
  return await res.json();
}

const manifest = await loadManifest();
await createHarness(manifest);
