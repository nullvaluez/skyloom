// Keep the recorded positions, velocities and original per-contact ages.
// Advance only the transport clock. The player discards repeat poll epochs.
function replayPoll(recording, timeMs = Date.now()) {
  const timestamp = value => value > 1e11 ? timeMs : timeMs / 1000;
  const body = { ...recording, now: timestamp(recording.now), retrievedAt: timeMs };
  if (Number.isFinite(recording.ctime)) body.ctime = timestamp(recording.ctime);
  return body;
}

module.exports = { replayPoll };
