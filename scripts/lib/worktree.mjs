// Worktree classification for the release gate.
//
// `git status --porcelain` mixes two different conditions that used to be one
// boolean. Tracked files that differ from HEAD make a receipt unreproducible
// from the commit it names, so the release refuses them unless the operator
// passes --allow-dirty deliberately. Untracked files (plan inputs, local
// evidence, spikes) are normal in this repo and only warn: they are not part of
// the committed tree the receipt cites, and they are still hashed into the
// frozen candidate when they land inside the deploy allowlist.
export function classifyWorktreeStatus(text) {
  const tracked = [];
  const untracked = [];
  for (const line of String(text ?? '').split('\n')) {
    if (!line.trim()) continue;
    const code = line.slice(0, 2);
    const file = line.slice(3).trim();
    if (code === '??') untracked.push(file);
    else tracked.push(file);
  }
  return { tracked, untracked };
}
