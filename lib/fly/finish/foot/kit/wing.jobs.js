import { fetchAgain } from '../../fetch-again.js';
import { given } from '../../pace/serve.js';
import { unpackFilms } from './films.js';
import { unpackBody } from './skin.js';
import { wingShape } from './wing.js';

/** For the workshop (finish/pace/workshop.js): fetches and unpacks the films of the wing and cuts its cloth; and the body of the pilot. */
export const jobs = { async wing({ url, file: here }) { const shape = wingShape(), file = await unpackFilms(here ?? await fetchAgain(url, 'arrayBuffer')); return given({ shape, ...file }, [...Object.values(shape), ...Object.values(file.films).map((f) => f.data)].map((a) => a.buffer)); },
  async body({ url, file }) { const b = await unpackBody(file ?? await fetchAgain(url, 'arrayBuffer')); return given(b, Object.values(b).filter((a) => ArrayBuffer.isView(a)).map((a) => a.buffer)); } };
