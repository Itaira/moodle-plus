// One reader per hiring system. A reader has `list(source, { fetch, now })` and, when its list has no descriptions,
// `detail(source, job, { fetch })`. See docs/jobs.md "Adding an employer".
import * as workday from './workday.js';
import * as greenhouse from './greenhouse.js';
import * as lever from './lever.js';
import * as smartrecruiters from './smartrecruiters.js';
import * as amazon from './amazon.js';
import * as eightfold from './eightfold.js';
import * as comeet from './comeet.js';
import * as apple from './apple.js';
import * as elbit from './elbit.js';
import * as google from './google.js';
import * as techmap from './techmap.js';

export const READERS = { workday, greenhouse, lever, smartrecruiters, amazon, eightfold, comeet, apple, elbit, google, techmap };
