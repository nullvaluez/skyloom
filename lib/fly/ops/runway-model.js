// Fixed-step runway handling. The airframe owns spool response in both flight
// models. Wheel loads and control rates are integrated here, never in the HUD.
import { airportFrame, airportLocal, airportPoint } from '../operations-airports.js';
import { spoolEngine } from '../flight-character.js';
import { APPROACH_SLOPE, TOUCHDOWN_AIM_M } from '../operations-paths.js';
import { runwayLift } from '../runway-flight.js';
import { angle, clamp } from './util.js';

const follow = (current, target, rate, dt) => target + (current-target)*Math.exp(-rate*dt);
export function runwayState() {
  return { steering:0, brake:0, pitchRate:0, flare:0, settle:0, touchdownPitch:0,
    compression:0, rollM:0, climb:0, reverse:false, score:null, noseLoad:1 };
}

// Measure against the touchdown zone, not the relief under the approach.
// A ravine before the threshold should not trigger a spurious flare cue.
export function aimingHeight(ops) {
  const a=ops.airport, end=ops.reverse ? airportFrame(a).length-(a.thresholdB||0) : (a.thresholdA||0);
  return airportPoint(a,end + (ops.reverse?-1:1)*TOUCHDOWN_AIM_M).y + runwayLift + ops.profile.clearance;
}

export function runwayPath(ops, f) {
  const a=ops.airport, frame=airportFrame(a), local=airportLocal(a,f.pos.x,f.pos.z);
  const distance=ops.reverse ? local.along-frame.length+(a.thresholdB||0) : (a.thresholdA||0)-local.along;
  const targetHeight=aimingHeight(ops)+Math.max(0,distance+TOUCHDOWN_AIM_M)*APPROACH_SLOPE;
  const height=f.pos.y-(airportPoint(a,local.along).y+runwayLift+ops.profile.clearance);
  return {distance,height,targetHeight,vertical:f.pos.y-targetHeight,
    lateral:local.cross*(ops.reverse?-1:1),
    headingError:angle(frame.heading+(ops.reverse?Math.PI:0)-f.heading),
    remaining:ops.reverse?local.along:frame.length-local.along};
}

export function runwayRoll(o,f,cmd,dt,surface,floor,brake) {
  const p=o.profile, r=o.runway;
  const heavy=p.length>40, rolling=o.phase==='landingRoll';
  const onStrip=surface?.kind==='runway';
  const speedRatio=clamp(f.speed/p.rotate,0,1);
  const h=f.cfg.handling;
  const residual=Math.max(0,(f.engineSpool??0)*p.accel-.22)*(h?.down??0);
  const taxiPower=clamp(.22/p.accel+(p.taxiSpeed-f.speed-residual)*.38,0,o.throttle);
  if (brake>.1 && !o.taxiAssist) o.throttle=0;
  if (!rolling || f.speed<9 || o.throttle>.2) r.reverse=false;
  const demand=brake>.1 || r.reverse ? 0 : o.taxiAssist ? taxiPower : o.throttle;
  const power=spoolEngine(f,demand,dt);
  r.brake=follow(r.brake,Math.max(brake,Number(o.parkingBrake)),brake>.1?5.4:8,dt);
  const resistance=.18+.000105*f.speed*f.speed;
  const spoilers=rolling && o.throttle<.35 ? speedRatio : 0;
  o.telemetry.spoilers=spoilers;
  o.telemetry.reverse=Number(r.reverse);
  const thrust=power*p.accel*(1-.08*speedRatio);
  const decel=p.braking*r.brake*(.76+.24*r.noseLoad)+spoilers*.85+(r.reverse?1.65:0);
  const slope=onStrip ? (surface.airport.b.elevation-surface.airport.a.elevation)/airportFrame(surface.airport).length : 0;
  f.speed=Math.max(0,f.speed+dt*(thrust-resistance-decel-9.81*slope*(o.reverse?-1:1)));
  if (o.parkingBrake && f.speed<.4) f.speed=0;
  r.rollM+=f.speed*dt;

  // At speed the tyres are limited by lateral grip, not by a constant yaw
  // rate. Neutral rudder damps a small heading error until taxi speed.
  const stick=clamp(cmd.turn||0,-1,1);
  r.steering=follow(r.steering,stick,heavy?5.5:8,dt);
  const taxiLimit=Math.min(f.speed/(heavy?13:7),heavy?.46:.7);
  const wheelRate=Math.min(taxiLimit,(3.4-1.1*r.brake)/Math.max(1,f.speed));
  let yaw=r.steering*wheelRate;
  if (onStrip && f.speed>p.taxiSpeed*1.4 && Math.abs(stick)<.05) {
    const error=angle(airportFrame(surface.airport).heading+(o.reverse?Math.PI:0)-f.heading);
    const cross=surface.cross*(o.reverse?-1:1);
    if (Math.abs(error)<.23) yaw+=clamp(1.4*error-cross/Math.max(44,2.4*f.speed),-wheelRate,wheelRate);
  }
  f.heading+=yaw*dt;
  f.turnRate=0;
  f.bank=follow(f.bank,0,8,dt);
  const pulling=clamp(cmd.pitch||0,0,1);
  const loading=onStrip && !rolling && !o.parkingBrake && o.throttle>.55
    ? clamp((f.speed/p.rotate-.87)/.13,0,1) : 0;
  const target=loading*pulling*(heavy?.145:.17);
  f.pitch=follow(f.pitch,target,rolling?2.4:heavy?2.1:3.4,dt);
  r.noseLoad=clamp(1-f.pitch/.055,0,1);
  f.pos.y=floor;
  o.vy=0;
  return onStrip && f.speed>=p.rotate && f.pitch>.061 && loading>0;
}

export function runwayAir(o,f,cmd,dt) {
  const p=o.profile, h=f.cfg.handling, r=o.runway;
  const approach=o.phase==='approach';
  const path=approach ? runwayPath(o,f) : null;
  const low=approach && path.distance<440 && path.distance>-900 && path.height<16 && Math.abs(path.lateral)<p.length+40;
  const thrust=spoolEngine(f,o.throttle,dt);
  const speedError=thrust*f.cfg.speeds.cruise-f.speed;
  const drag=9.81*Math.max(0,Math.sin(f.pitch))*.5 + (h?.drag??.2)*p.accel*Math.sin(f.bank)**2;
  // Idle retains energy in the flare, with increasing drag as the nose rises.
  f.speed=Math.max(0,f.speed+dt*(clamp(speedError*.76,-p.accel*(low?.22:.38),p.accel*(.4+.6*thrust))-drag));
  const turn=clamp(cmd.turn||0,-1,1), pitch=clamp(cmd.pitch||0,-1,1);
  const bankLimit=approach ? (low?.15:.36) : .68;
  const wantedRate=Math.min(h?.approach??.2,9.81*Math.tan(bankLimit)/Math.max(f.speed,12));
  f.turnRate=follow(f.turnRate,turn*wantedRate,(h?.rate??3)*(approach?1.6:1),dt);
  f.heading+=f.turnRate*dt;
  f.bank=follow(f.bank,clamp(Math.atan(f.speed*f.turnRate/9.81),-bankLimit,bankLimit),h?.bank??3,dt);
  const rate=(h?.approach??.22)*(approach?.43:1);
  r.pitchRate=follow(r.pitchRate,pitch*rate,approach?8:6,dt);
  r.climb=Math.max(0,r.climb-dt);
  // On short final a pull eases the descent toward a shallow settling angle.
  // At go-around power the limit disappears and the pilot can climb away.
  const flare=low && o.throttle<.54 && pitch>0;
  const before=f.pitch;
  if (flare) {
    const settle=-Math.asin(Math.min(.038,1.05/Math.max(f.speed,20)));
    f.pitch=follow(f.pitch,settle,3.8*pitch,dt);
    r.pitchRate=0;
  } else f.pitch=clamp(f.pitch+r.pitchRate*dt,-.45,.4);
  if (r.climb>0 && pitch>=0) f.pitch=follow(f.pitch,clamp(f.pitch,.092,.185),3,dt);
  r.flare=follow(r.flare,low?clamp((f.pitch+.053)/.037,0,1):0,4,dt);
  // Pitch is the flight-path angle. AoA and strut compression belong to
  // the presentation. Sink still responds to energy, bank and ground effect.
  const stall=clamp(1-f.speed/p.stall,0,1);
  const effect=low ? .16*clamp(1-path.height/11,0,1) : 0;
  const desired=Math.sin((before+f.pitch)/2)*f.speed-14*stall-.85*Math.sin(f.bank)**2;
  o.vy=follow(o.vy,desired<0?desired*(1-effect):desired,low?3.9:2.65,dt);
  f.pos.y+=o.vy*dt;
}

export function settleLanding(o,f,detail) {
  const r=o.runway;
  r.score={...detail,sink:o.lastTouchdown.sink,quality:o.lastTouchdown.quality};
  r.settle=1;
  r.compression=clamp(o.lastTouchdown.sink/4,.2,1);
  r.touchdownPitch=Math.max(.018,f.pitch+.052+r.flare*.04);
  r.pitchRate=0;
  r.noseLoad=0;
  f.pitch=r.touchdownPitch;
  f.turnRate=0;
  o.throttle=0;
  o.taxiAssist=false;
}
