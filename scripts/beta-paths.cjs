// A labelled review gets its own build and receipts. Leave CI paths intact.
const tag = process.env.FLY_CHECK_LABEL;
if (tag && !/^[a-zA-Z0-9_-]+$/.test(tag)) throw Error('Invalid check label');
module.exports = {
  buildDir: tag ? '.next-explorer-' + tag : '.next-explorer',
  evidence: tag ? '.graphics-review/beta/' + tag : '.graphics-review/beta',
};
