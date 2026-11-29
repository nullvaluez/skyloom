'use client';

import { useState } from 'react';
import { reviewSurfaceOn } from '@/lib/fly/player-surface';
import { useFlyStore } from '@/stores/fly-store';
import { hasPilotSeat, pilotSeatSelected } from '@/lib/fly/pilot-seat';
import { useIsTouch } from '@/hooks/use-is-touch';
import { MAP_STYLE_KEY, MAP_STYLES } from '@/lib/fly/map-style';
// Round 16: quality + sound persist — but ONLY from the click sites below. The
// automatic quality ladder is a live response to this session's frame times
// and must never be written to storage.
import { crashStakesOn, saveCrashMode, saveQualityTier, saveSoundOn, QUALITY_TIER_KEY } from '@/lib/fly/fly-settings';
import { worldPassPresetNeedsReload } from '@/lib/fly/world-pass';
import { CRASH } from '@/lib/fly/fly-constants';
// SHIP PASS RL-2 (CHALLENGE_LAYER): the stakes row becomes "Challenge mode".
import { challengeLayerOn, challengeOn, saveChallenge } from '@/lib/fly/challenge';
import { immersiveOn, readReducedMotion, saveReducedMotion } from '@/lib/fly/immersive';
import { visualsAvailable, saveVisuals, setVisualsLive } from '@/lib/fly/visuals-profile';
import { GuestSaveControls } from './GuestSaveControls';
import { ConditionsPanel } from './ConditionsPanel';
import { conditionsOn } from '@/lib/fly/player-conditions';
import { FlightComfortSettings } from './FlightComfortSettings';
// Living World (MENU_GLASS): the glass rows. Flag off renders the markup below
// each `GLASS_ON ?` unchanged.
import { GLASS_ON, GlassField, GlassToggle } from './LivingGlass';
// PLAY PASS (CALM_HUD): the HUD mode row, glass only (the frozen zinc menu of
// MENU_GLASS off stays the pre-pass menu; H still cycles the modes there).
import { CALM, HUD_MODES, hudModeLabel, hudModeNote, saveHudMode } from './calm-hud';
// SHIP PASS FRAME rows imports begin
import { useSyncExternalStore } from 'react';
import { cadenceReadout, frameCadence, setFrameCadence, subscribeCadenceTruth, subscribeFrameCadence } from '@/lib/fly/frame-api';
import { shipPassOn } from '@/lib/fly/ship-pass';
import { deviceFeature } from '@/lib/fly/device-policy';
// FR-9: the rows exist only with PACE_ADAPT on (resolved once per page load).
const FRAME_ROWS_ON = shipPassOn('PACE_ADAPT');
// SHIP PASS FRAME rows imports end

const TIERS = ['low', 'medium', 'high', 'ultra'];
const VISUALS_ROW = [
  ['enhanced', 'Enhanced'],
  ['classic', 'Classic'],
];

/**
 * R25 A (FRONT DOOR): the settings rows, extracted from PauseMenu so the
 * title's Settings sheet and the pause card are one implementation.
 *
 * `sheet` = the title's Settings sheet: plan order (Visuals, Map style,
 * Quality, Sound, Reduced motion, Flight stakes), `settings-*` testids, and
 * Reduced motion always offered (it also slows the title orbit).
 * Pause (default): the pre-R25 pause rows in their pre-R25 order and markup —
 * byte-identical DOM when no R25 visual block ships (the Visuals row renders
 * only when visualsAvailable()).
 */
export function SettingsRows({ sheet = false, includeConditions = true }) {
  const qualityPreset = useFlyStore((s) => s.qualityPreset);
  const soundOn = useFlyStore((s) => s.soundOn);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const visuals = useFlyStore((s) => s.visuals);
  const chaseFraming = useFlyStore(s => s.chaseFraming);
  const seatAvailable = useFlyStore(hasPilotSeat);
  const pilotSelected = useFlyStore(pilotSeatSelected);
  const isTouch = useIsTouch();
  const encountersEnabled = useFlyStore(s => s.encountersEnabled);
  const hudMode = useFlyStore((s) => s.hudMode);
  // Round 18: the stakes pick lives in a fly-settings module cache, not the
  // store. The rows mount each time the pause card / sheet opens, so a lazy
  // read on mount is current by construction.
  const [stakes, setStakes] = useState(() => crashStakesOn());
  // SHIP PASS RL-2: read once per mount like the stakes (module cache).
  const [challenge, setChallenge] = useState(() => challengeOn());
  const [reducedMotion, setReducedMotion] = useState(() => readReducedMotion());
  const store = useFlyStore.getState();
  const tid = (id) => (sheet ? `settings-${id}` : undefined);

  const pickMapStyle = (style) => {
    try {
      window.localStorage.setItem(MAP_STYLE_KEY, style);
    } catch {
      // storage blocked — the live choice still applies for this session
    }
    useFlyStore.getState().setMapStyle(style);
  };

  // TRUE EARTH (PLAYER_SURFACE): the look switches are review/automation only.
  const lookSwitches = reviewSurfaceOn();
  const pickVisuals = (key) => {
    setVisualsLive(key); // live: C/D materials re-key on the epoch bump
    saveVisuals(key); // a CLICKED profile is a choice — persist it
  };
  const pickQuality = (tier) => {
    store.setQualityPreset(tier);
    saveQualityTier(tier); // a CLICKED tier is a choice — persist it
  };
  // The selected button is the player's choice, not a governor reduction.
  const qualityOn = (tier) => qualityPreset === tier;
  const flipSound = () => {
    // Keep the existing toggle as the single source of truth for the
    // flip, then persist whatever it landed on.
    store.toggleSound();
    saveSoundOn(useFlyStore.getState().soundOn);
  };
  const flipReduced = () => {
    const next = !reducedMotion;
    saveReducedMotion(next);
    setReducedMotion(next);
  };
  const flipStakes = () => {
    const next = !stakes;
    saveCrashMode(next); // a CLICKED mode is a choice — persist it
    setStakes(next);
  };
  // SHIP PASS RL-2: one switch for the arcade layer. Crashes ride it, so the
  // Round 18 key is written in step (it is also what `?flags=-CHALLENGE_LAYER`
  // reads, so the pre-pass arm follows the player's last choice).
  const flipChallenge = () => {
    const next = !challenge;
    saveChallenge(next); // a CLICKED mode is a choice — persist it
    saveCrashMode(next);
    setChallenge(next);
    setStakes(next);
  };
  const pickChase = (value) => {
    if (seatAvailable) useFlyStore.getState().selectF35View(value === 'pilot');
    if (value === 'pilot') return;
    useFlyStore.setState({ chaseFraming: value });
    try {
      localStorage.setItem('fly-chase-framing', value);
    } catch {
      // storage blocked — the live choice still applies for this session
    }
  };
  const flipEncounters = () => {
    useFlyStore.setState({ encountersEnabled: !encountersEnabled });
    try {
      localStorage.setItem('fly-encounters', encountersEnabled ? '0' : '1');
    } catch {
      // storage blocked — the live choice still applies for this session
    }
  };
  const seg = (on) => (on ? '' : undefined);
  const pickHud = (mode) => store.setHudMode(saveHudMode(mode)); // a CLICKED mode is a choice — persist it

  const visualsRow = visualsAvailable() && lookSwitches && (GLASS_ON ? (
    <GlassField key="visuals" label="Visuals" testid={sheet ? 'settings-visuals' : undefined}>
      <div className="lg-seg" role="group" aria-label="Visuals">
        {VISUALS_ROW.map(([key, label]) => (
          <button
            key={key}
            type="button"
            data-testid={`settings-visuals-${key}`}
            aria-pressed={visuals === key}
            data-on={seg(visuals === key)}
            onClick={() => pickVisuals(key)}
          >
            {label}
          </button>
        ))}
      </div>
    </GlassField>
  ) : (
    <div key="visuals" className="rounded-md border border-zinc-700/60 p-2" data-testid={sheet ? 'settings-visuals' : undefined}>
      <div className="mb-1.5 text-center text-[10px] uppercase tracking-widest text-zinc-500">
        Visuals
      </div>
      <div className="grid grid-cols-2 gap-1">
        {VISUALS_ROW.map(([key, label]) => (
          <button
            key={key}
            data-testid={`settings-visuals-${key}`}
            aria-pressed={visuals === key}
            onClick={() => pickVisuals(key)}
            className={`rounded py-1 text-xs phone:min-h-11 ${
              visuals === key
                ? 'bg-zinc-100 font-medium text-zinc-900'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  ));

  const ULTRA_NOTE = 'Ultra adds finer clouds for powerful desktops. Effects still adapt to keep flight smooth.';
  let worldDetailNote = null;
  if (worldPassPresetNeedsReload(qualityPreset)) {
    let saved = false;
    try { saved = window.localStorage.getItem(QUALITY_TIER_KEY) === qualityPreset; } catch { /* Storage may be blocked. */ }
    worldDetailNote = saved
      ? 'World detail updates the next time you load Skyloom.'
      : 'World detail stays unchanged. This browser couldn’t save your quality choice.';
  }
  const qualityNote = [worldDetailNote, qualityPreset === 'ultra' ? ULTRA_NOTE : null].filter(Boolean).join(' ') || null;
  const qualityRow = GLASS_ON ? (
    <GlassField key="quality" label="Quality" note={qualityNote}>
      <div className="lg-seg" role="group" aria-label="Quality">
        {TIERS.map((tier) => (
          <button
            key={tier}
            type="button"
            data-testid={tid(`quality-${tier}`)}
            aria-pressed={qualityOn(tier)}
            data-on={seg(qualityOn(tier))}
            onClick={() => pickQuality(tier)}
          >
            {tier}
          </button>
        ))}
      </div>
    </GlassField>
  ) : (
    <div key="quality" className="rounded-md border border-zinc-700/60 p-2">
      <div className="mb-1.5 text-center text-[10px] uppercase tracking-widest text-zinc-500">
        Quality
      </div>
      <div className="grid grid-cols-4 gap-1">
        {TIERS.map((tier) => (
          <button
            key={tier}
            data-testid={tid(`quality-${tier}`)}
            aria-pressed={qualityOn(tier)}
            onClick={() => pickQuality(tier)}
            className={`rounded py-1 text-xs capitalize phone:min-h-11 ${
              qualityOn(tier)
                ? 'bg-zinc-100 font-medium text-zinc-900'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            {tier}
          </button>
        ))}
      </div>
      {qualityNote && <p className="mt-2 text-xs text-zinc-400">{qualityNote}</p>}
    </div>
  );

  const mapStyleRow = lookSwitches && (GLASS_ON ? (
    <GlassField key="map-style" label="Map style">
      <div className="lg-seg" role="group" aria-label="Map style">
        {MAP_STYLES.map(([key, label]) => (
          <button
            key={key}
            type="button"
            data-testid={tid(`style-${key}`)}
            aria-pressed={mapStyle === key}
            data-on={seg(mapStyle === key)}
            onClick={() => pickMapStyle(key)}
          >
            {label}
          </button>
        ))}
      </div>
    </GlassField>
  ) : (
    <div key="map-style" className="rounded-md border border-zinc-700/60 p-2">
      <div className="mb-1.5 text-center text-[10px] uppercase tracking-widest text-zinc-500">
        Map style
      </div>
      <div className={`grid ${sheet ? 'grid-cols-2' : 'grid-cols-3'} gap-1`}>
        {MAP_STYLES.map(([key, label]) => (
          <button
            key={key}
            data-testid={tid(`style-${key}`)}
            onClick={() => pickMapStyle(key)}
            className={`rounded py-1 text-xs phone:min-h-11 ${
              mapStyle === key
                ? 'bg-zinc-100 font-medium text-zinc-900'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  ));

  // TRUE EARTH (CONDITIONS): time of day and weather; absent with the flag off.
  const conditionsRow = conditionsOn() && <ConditionsPanel key="conditions" />;

  const onOff = (v) => (v ? 'On' : 'Off');
  const soundRow = GLASS_ON ? (
    <GlassToggle key="sound" testid={tid('sound')} label="Sound" value={onOff(soundOn)} on={soundOn} name={`Sound: ${onOff(soundOn)}`} onClick={flipSound} />
  ) : (
    <MenuButton key="sound" testid={tid('sound')} onClick={flipSound}>
      Sound: {soundOn ? 'On' : 'Off'}
    </MenuButton>
  );

  const reducedRow = (sheet || (mapStyle === 'satellite' && immersiveOn())) && (GLASS_ON ? (
    <GlassToggle
      key="reduced-motion"
      testid={tid('reduced-motion')}
      label="Reduced motion"
      value={onOff(reducedMotion)}
      on={reducedMotion}
      name={`Reduced motion: ${onOff(reducedMotion)}`}
      onClick={flipReduced}
    />
  ) : (
    <MenuButton key="reduced-motion" testid={tid('reduced-motion')} onClick={flipReduced}>
      Reduced motion: {reducedMotion ? 'On' : 'Off'}
    </MenuButton>
  ));

  // Round 18: the stakes switch. Crashes are ON by default (the user's call);
  // "Forgiving" restores the round-17 flight model exactly — the same read
  // gate as CRASH.enabled, so nothing about a forgiving session differs from
  // R17 by a single frame.
  const stakesValue = stakes ? 'Crashes ON' : 'Forgiving';
  // SHIP PASS RL-2 (CHALLENGE_LAYER on): the same row, testids kept, is
  // "Challenge mode" — crashes, combos, near-misses, the run summary and the
  // tower-buzz contracts in one opt-in switch (D2). Calm is the default.
  const challengeValue = challenge ? 'On' : 'Off';
  const challengeName = `Challenge mode: ${challengeValue} (crashes, combos, near-misses, tower buzzes)`;
  const stakesRow = challengeLayerOn() ? (GLASS_ON ? (
    <GlassToggle
      key="stakes"
      testid={sheet ? 'settings-stakes' : 'pause-stakes'}
      label="Challenge mode"
      value={challengeValue}
      on={challenge}
      tone="caution"
      name={challengeName}
      onClick={flipChallenge}
    />
  ) : (
    <MenuButton key="stakes" testid={sheet ? 'settings-stakes' : 'pause-stakes'} onClick={flipChallenge}>
      Challenge mode: {challengeValue}
    </MenuButton>
  )) : CRASH.enabled && (GLASS_ON ? (
    <GlassToggle
      key="stakes"
      testid={sheet ? 'settings-stakes' : 'pause-stakes'}
      label="Flight stakes"
      value={stakesValue}
      on={stakes}
      tone="caution"
      name={`Flight stakes: ${stakesValue}`}
      onClick={flipStakes}
    />
  ) : (
    <MenuButton key="stakes" testid={sheet ? 'settings-stakes' : 'pause-stakes'} onClick={flipStakes}>
      Flight stakes: {stakes ? 'Crashes ON' : 'Forgiving'}
    </MenuButton>
  ));

  const views = seatAvailable ? ['world', 'close', 'pilot'] : ['world', 'close'];
  const viewLabel = seatAvailable ? 'Flight view' : 'Chase view';
  const selectedView = pilotSelected ? 'pilot' : chaseFraming;
  const viewNames = { world: 'World', close: 'Close', pilot: 'Cockpit' };
  const seatHint = pilotSelected && <p className="mt-2 text-xs text-zinc-400">{isTouch
    ? 'Drag the window to look around. Lift your finger to face forward.'
    : 'Drag to look around. Hold [ or ] to glance sideways, or Page Up / Down to look up or down. Press 4 to switch views.'}</p>;
  const flightViewRows = GLASS_ON ? (
    <>
      <GlassField label={viewLabel}>
        <div className="lg-seg" role="group" aria-label={viewLabel}>
          {views.map((value) => (
            <button
              key={value}
              type="button"
              data-testid={`settings-chase-${value}`}
              aria-pressed={selectedView === value}
              data-on={seg(selectedView === value)}
              onClick={() => pickChase(value)}
            >
              {viewNames[value]}
            </button>
          ))}
        </div>
      </GlassField>
      {seatHint}
      <GlassToggle
        label="Nearby invitations"
        value={onOff(encountersEnabled)}
        on={encountersEnabled}
        name={`Nearby invitations: ${onOff(encountersEnabled)}`}
        onClick={flipEncounters}
      />
    </>
  ) : (
      <div className="rounded-md border border-zinc-700/60 p-2">
        <div className="mb-2 text-xs text-zinc-300">{viewLabel}</div>
        <div className={`grid ${seatAvailable ? 'grid-cols-3' : 'grid-cols-2'} gap-1`}>
          {views.map(value=><button key={value} data-testid={`settings-chase-${value}`} aria-pressed={selectedView===value} className="min-h-11 rounded bg-zinc-800 text-sm aria-pressed:bg-zinc-100 aria-pressed:text-zinc-900" onClick={()=>pickChase(value)}>{viewNames[value]}</button>)}
        </div>
        {seatHint}
        <button className="mt-2 min-h-11 w-full rounded bg-zinc-800 text-sm" aria-pressed={encountersEnabled} onClick={flipEncounters}>Nearby invitations: {encountersEnabled?'On':'Off'}</button>
      </div>
  );

  const hudRow = CALM && GLASS_ON && (
    <GlassField key="hud" label="HUD" note={hudModeNote(hudMode)} testid={sheet ? 'settings-hud' : 'pause-hud'}>
      <div className="lg-seg" role="group" aria-label="HUD">
        {HUD_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            data-testid={`settings-hud-${mode}`}
            aria-pressed={hudMode === mode}
            data-on={seg(hudMode === mode)}
            onClick={() => pickHud(mode)}
          >
            {hudModeLabel(mode)}
          </button>
        ))}
      </div>
    </GlassField>
  );

  // SHIP PASS FRAME rows begin
  // FR-9 (D12): 60 by default. Desktop offers "Match display"; touch devices
  // offer "Battery saver" (30 fps plus the phone-lean profile). The mode is
  // persisted by lib/fly/frame-api.js (FRAME_RATE_KEY) and applied by
  // FlyCanvas + the governor. With PACE_ADAPT off this renders nothing.
  const frameMode = useSyncExternalStore(subscribeFrameCadence, frameCadence, () => '60');
  const pickFrame = (mode) => {
    store.setFrameRateMode?.(setFrameCadence(mode));
  };
  const batterySaver = FRAME_ROWS_ON && deviceFeature('BATTERY_SAVER').allowed;
  const matchDisplay = FRAME_ROWS_ON && deviceFeature('MATCH_DISPLAY').allowed;
  const measuredCadence = useSyncExternalStore(subscribeCadenceTruth, cadenceReadout, () => '');
  const policyNote = batterySaver
    ? 'Caps the frame rate at 30 and lightens the sky and shadows. Longer battery, cooler phone.'
    : 'Match display follows your monitor (half rate on Ultra above 100 Hz).';
  const frameNote = measuredCadence ? policyNote + ' ' + measuredCadence : policyNote;
  const frameRows = !FRAME_ROWS_ON ? null : batterySaver ? (
    GLASS_ON ? (
      <GlassToggle
        key="battery-saver"
        testid={sheet ? 'settings-battery-saver' : 'pause-battery-saver'}
        label="Battery saver"
        value={onOff(frameMode === '30')}
        on={frameMode === '30'}
        name={`Battery saver: ${onOff(frameMode === '30')}`}
        onClick={() => pickFrame(frameMode === '30' ? '60' : '30')}
      />
    ) : (
      <MenuButton key="battery-saver" testid={sheet ? 'settings-battery-saver' : 'pause-battery-saver'} onClick={() => pickFrame(frameMode === '30' ? '60' : '30')}>
        Battery saver: {frameMode === '30' ? 'On' : 'Off'}
      </MenuButton>
    )
  ) : matchDisplay ? (
    GLASS_ON ? (
      <GlassField key="frame-rate" label="Frame rate" note={frameNote} testid={sheet ? 'settings-frame-rate' : 'pause-frame-rate'}>
        <div className="lg-seg" role="group" aria-label="Frame rate">
          {[
            ['60', '60'],
            ['display', 'Match display'],
          ].map(([mode, label]) => (
            <button key={mode} type="button" data-testid={`settings-frame-rate-${mode}`} aria-pressed={frameMode === mode} data-on={seg(frameMode === mode)} onClick={() => pickFrame(mode)}>
              {label}
            </button>
          ))}
        </div>
      </GlassField>
    ) : (
      <MenuButton key="frame-rate" testid={sheet ? 'settings-frame-rate' : 'pause-frame-rate'} onClick={() => pickFrame(frameMode === 'display' ? '60' : 'display')}>
        Frame rate: {frameMode === 'display' ? 'Match display' : '60'}
      </MenuButton>
    )
  ) : null;
  // SHIP PASS FRAME rows end

  return sheet ? (
    <>
      {includeConditions && conditionsRow}
      {visualsRow}
      {mapStyleRow}
      {qualityRow}
      {soundRow}
      <FlightComfortSettings />
      {reducedRow}
      {stakesRow}
      <GuestSaveControls />
      {hudRow}
      {frameRows}
      {flightViewRows}
    </>
  ) : (
    <>
      {includeConditions && conditionsRow}
      {visualsRow}
      {qualityRow}
      {mapStyleRow}
      {soundRow}
      <FlightComfortSettings />
      {reducedRow}
      {stakesRow}
      <GuestSaveControls />
      {hudRow}
      {frameRows}
      {flightViewRows}
    </>
  );
}

/** The pause/sheet menu button (moved here from PauseMenu unchanged). */
export function MenuButton({ children, onClick, primary = false, testid, disabled = false }) {
  return (
    <button
        onClick={onClick}
        disabled={disabled}
      data-testid={testid}
      // `phone:min-h-11` is 44px — MOBILE_UI.minTargetPx, the size
      // verify-mobile-layout gates every visible control against. The desktop
      // `py-1.5 text-sm` row (30px) is unchanged: a mouse does not need 44px
      // and the menu would grow 40% taller for nothing.
      className={`w-full rounded-md py-1.5 text-sm phone:min-h-11 phone:py-2.5 ${
        primary
          ? 'bg-zinc-100 font-medium text-zinc-900 hover:bg-white'
          : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
      }`}
    >
      {children}
    </button>
  );
}
