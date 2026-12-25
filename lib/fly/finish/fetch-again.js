/**
 * What belongs to the game must come: a request that fails is made again after
 * a pause, for ever and without a word, so a minute without a network costs a
 * minute and not the city. Only "not there" (404, 410) is an answer.
 */
export async function again(task) {
  for (let pause = 500; ; pause = Math.min(pause * 2, 20000)) {
    try { return await task(); } catch (error) { if (error.final) throw error; }
    await new Promise((done) => { setTimeout(done, pause * (0.8 + 0.4 * Math.random())); });
  }
}

/** as: 'json', 'arrayBuffer' or 'blob'. A body that breaks off is asked for again too. */
export const fetchAgain = (url, as) => again(async () => {
  const answer = await fetch(url, { signal: AbortSignal.timeout(45000) }); // a line that hangs is a failure too
  if (!answer.ok) throw Object.assign(new Error(`${url}: ${answer.status}`), { final: answer.status === 404 || answer.status === 410 });
  return answer[as]();
});
