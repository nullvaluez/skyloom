import { ADVENTURES, adventureById } from './adventures.mjs';
import { activityCourse } from './adventure-activities.mjs';
import { AdventureController } from './adventure-controller.mjs';
import { bearingDeg, distanceM, offsetPoint, gateCrossing, validAircraft } from './adventure-geometry.mjs';

// Short flights use the same geometry and swept crossings as Adventures. No
// persisted journey, reward, aircraft, or launch slot belongs to this session.
export function scenicRoute(dest) {
  return dest && ADVENTURES.find(route => route.destinationId === dest.id);
}

function manhattanCourse(course) {
  const hudson = course.kind === 'corridor';
  let points;
  if (hudson) {
    // The original checkpoint corridor cuts east across Midtown. Follow the
    // river itself, with the west side of Manhattan on the right.
    points = [[40.6979,-74.0274],[40.7143,-74.0231],[40.7328,-74.0195],
      [40.7498,-74.0161],[40.7684,-74.0054]].map(([lat,lon]) => ({lat, lon, altM: 740}));
  } else {
    // Shorten wide jet turns while keeping Liberty on the right at the apex.
    const radius = course.radiusM;
    const sweep = Math.min(120, 52 * course.speed / radius * 180 / Math.PI);
    const entry = 301;
    const centre = offsetPoint(course.center, entry + sweep/2 + 180, Math.max(0, radius - 1550));
    const count = Math.max(4, Math.ceil(sweep / 15));
    points = Array.from({length:count+1}, (_,i) =>
      offsetPoint(centre, entry + sweep * i / count, radius, 760));
  }
  const headings = points.map((_,i) => bearingDeg(points[Math.max(0,i-1)], points[Math.min(points.length-1,i+1)]));
  const approach = offsetPoint(points[0], headings[0] + 180, course.gateRadiusM + course.speed * 20);
  return {...course, points, headings, approach:{...approach,headingDeg:headings[0]},
    name:hudson ? 'Hudson River run' : 'Liberty Island flyby',
    instruction:hudson ? 'Follow the river north with Manhattan on your right.' : 'Bank right past Liberty Island and roll out over the harbour.'};
}

export function scenicPlan(routeId, activityId, aircraftId) {
  const route = adventureById(routeId);
  if (!route || !validAircraft(aircraftId)) return null;
  const activity = route.activities.find(a => a.id === activityId && a.kind !== 'photo');
  if (!activity) return null;
  const base = activityCourse(route, aircraftId, activity.id);
  const course = routeId === 'manhattan-skyline' ? manhattanCourse(base) : base;
  const metres = course.points.reduce((m, p, i) => m + distanceM(i ? course.points[i-1] : course.approach, p), 0);
  const dest = {...course.approach, id:'poi:scenic:'+activity.id+':'+aircraftId,
    name:course.name, kind:'scenic', region:route.place, clearM:null, groundM:null};
  return {route, aircraftId, course, dest, seconds:Math.round(metres / course.speed)};
}

export const scenicTime = seconds => seconds < 60 ? seconds+' sec' :
  Math.floor(seconds/60)+' min'+(seconds%60 ? ' '+seconds%60+' sec' : '');

const recordsKey = 'fly-scenic-bests-v1';
function recordKey(plan) { return plan.course.id + '/' + plan.aircraftId; }

export function scenicBest(plan) {
  try {
    const value = JSON.parse(localStorage.getItem(recordsKey) || '{}')[recordKey(plan)];
    return Number.isInteger(value) && value >= 0 && value <= 100 ? value : null;
  } catch { return null; }
}

// Use an isolated controller so retrying an activity cannot replace the
// active journey, award its medals or mutate a stored checkpoint.
export class ScenicRun extends AdventureController {
  constructor(plan, epoch, cue) {
    super();
    this.plan = plan;
    this.start(plan.route.id, { aircraftId:plan.aircraftId, conditions:'live' });
    this.replayId = plan.course.id;
    this.epoch = epoch;
    this.cue = cue;
    this.result = null;
    this.precision = 0;
    this.weakest = null;
    this.passed = 0;
    this.best = scenicBest(plan);
    this.entryGrace = 0;
  }
  offer() { return this.result ? null : this.plan.course; }
  onGate(a,b,course,index) {
    // Score the actual crossing, independent of the length of this frame's segment.
    const gate = course.points[index];
    const crossing = gateCrossing(a,b,gate,course.headings[index]);
    const offset = distanceM(crossing,gate);
    const lateral = offset / course.gateRadiusM;
    const dy = crossing.altM - gate.altM;
    const vertical = Math.abs(dy) / course.altitudeToleranceM;
    const error = .5 * (lateral + vertical);
    this.precision += Math.max(0, 1 - error);
    if (error > (this.weakest?.error ?? 0)) {
      const right = Math.sin((bearingDeg(gate,crossing)-course.headings[index])*Math.PI/180) > 0;
      const verticalMiss = vertical > lateral;
      const direction = verticalMiss ? (dy>0?'lower':'higher') : (right?'left':'right');
      const feet = (verticalMiss ? Math.abs(dy) : offset)*3.28084;
      const amount = feet >= 5 ? Math.round(feet/5)*5+' ft' : 'slightly';
      const tip = 'Aim '+amount+' '+direction+' at gate '+(index+1);
      this.weakest = { error, tip };
    }
    this.passed++;
    if (this.passed < course.points.length) this.cue?.('adventure_checkpoint');
  }
  recordActivity() {
    const score = Math.round(100 * this.precision / this.plan.course.points.length);
    const improved = this.best == null || score > this.best;
    if (improved) {
      this.best = score;
      try {
        const previous = JSON.parse(localStorage.getItem(recordsKey) || '{}');
        localStorage.setItem(recordsKey, JSON.stringify({...previous,[recordKey(this.plan)]:score}));
      } catch { /* best stays in this flight when storage is blocked */ }
    }
    this.result = {kind:'complete',score,improved,tip:score < 100 ? this.weakest?.tip : undefined};
    this.cue?.('activity_complete');
  }
  tick(dt,position,options={}) {
    if (this.result) return;
    super.tick(dt,position,options);
    if (this.result) return;
    const {course} = this.plan;
    const active = this.progress.active;
    if (active.status === 'retry' || active.activities[course.id] === 'missed') {
      this.result = {kind:'missed',tip:'Retry from the approach or keep exploring'};
    } else if (!this.attempt && !options.held && this.previous) {
      // Crossed the entry plane outside the opening. Allow a short recovery
      // and keep retry available even when the very first gate was missed.
      const {lat,lon} = course.points[0];
      const h = course.headings[0] * Math.PI / 180;
      const along = (position.lat-lat)*Math.cos(h)+(position.lon-lon)*Math.cos(lat*Math.PI/180)*Math.sin(h);
      this.entryGrace = along > 0 ? this.entryGrace + Math.min(dt,.5) : 0;
      if (this.entryGrace > 3) this.result = {kind:'missed'};
    }
  }
}
