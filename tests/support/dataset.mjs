// Shared dataset fixture for the unit tests.
//
// SNAPSHOT_DATE freezes wall-clock selection at the same date the CLI contract
// tests use: after the 2026-10-08 pricing adoption was retrieved (2026-10-12)
// and before the Devin Pro unmetered promotion ends on 2026-10-31. Passing
// atSnapshot() to selectRows()/conditionsFor() keeps every unit assertion
// deterministic no matter when the suite runs.
import fs from 'node:fs';
import {normalize} from '../../model.js';

export const SNAPSHOT_DATE = '2026-10-13';
export const atSnapshot = () => new Date(`${SNAPSHOT_DATE}T00:00:00Z`);

export const data = JSON.parse(fs.readFileSync(new URL('../../data/points.json', import.meta.url)));
export const meta = JSON.parse(fs.readFileSync(new URL('../../data/meta.json', import.meta.url)));
export const all = normalize(data, meta);
