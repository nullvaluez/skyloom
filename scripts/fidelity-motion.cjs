// The optional art-review pass records browser frame timestamps. Long frames
// keep their real duration in the clip. Timing runs never start a screencast.
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);

async function captureMotion(page, output, name, action) {
  if (process.env.FLY_REVIEW_MOTION !== '1') return action();
  const session = await page.context().newCDPSession(page);
  const directory = await fs.mkdtemp(path.join(output, '.motion-'));
  const frames = [];
  session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = 'f' + String(frames.length).padStart(5,'0') + '.jpg';
    frames.push({ file, time: metadata.timestamp, write: fs.writeFile(path.join(directory,file),Buffer.from(data,'base64')) });
    session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  try {
    await session.send('Page.startScreencast', { format:'jpeg', quality:77, maxWidth:1100, maxHeight:680, everyNthFrame:2 });
    const result = await action();
    await session.send('Page.stopScreencast');
    await Promise.all(frames.map(frame => frame.write));
    if (frames.length < 2) throw Error('The browser did not record the motion sequence');
    const lines = frames.flatMap((frame, i) => [
      "file '" + frame.file + "'",
      'duration ' + Math.max(.001, (frames[i+1]?.time ?? frame.time + .04) - frame.time).toFixed(4),
    ]);
    lines.push("file '" + frames.at(-1).file + "'");
    await fs.writeFile(path.join(directory,'frames.txt'),lines.join('\n') + '\n');
    await execFile('ffmpeg',['-v','error','-nostdin','-y','-f','concat','-safe','1','-i','frames.txt',
      '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-fps_mode','vfr','-c:v','libx264','-preset','veryfast','-crf','22',
      '-pix_fmt','yuv420p','-movflags','+faststart',path.resolve(output,name+'.mp4')],{cwd:directory,windowsHide:true});
    return result;
  } finally {
    await session.detach().catch(() => {});
    await Promise.allSettled(frames.map(frame => frame.write));
    await fs.rm(directory, {recursive:true,force:true});
  }
}
module.exports = { captureMotion };
