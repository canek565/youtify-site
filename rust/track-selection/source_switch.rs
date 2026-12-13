use std::cell::Cell;
thread_local! {
    static GENERATION: Cell<u32> = const { Cell::new(0) };
}

#[unsafe(no_mangle)]
pub extern "C" fn begin_source_switch() -> u32 {
    GENERATION.with(|counter| {
        let next = counter.get().wrapping_add(1).max(1);
        counter.set(next);
        next
    })
}

// Return a destination only for a full recording. Deezer currently offers clips.
#[unsafe(no_mangle)]
pub extern "C" fn source_destination(active: u32, requested: u32, busy: bool) -> u32 {
    if busy || requested == active { return 0; }
    match requested {
        1 | 3 => requested,
        _ => 0
    }
}

// Negative results distinguish a stale transition from a missing recording.
#[unsafe(no_mangle)]
pub extern "C" fn source_resume(token: u32, same: bool, ready: bool, position: f64, duration: f64) -> f64 {
    if !same || token == 0 || !GENERATION.with(|c| c.get() == token) { return -2.0; }
    if !ready { return -1.0; }
    let seconds = if position.is_finite() { position.max(0.0) } else { 0.0 };
    if duration.is_finite() && duration > 0.0 {
        seconds.min((duration - 0.05).max(0.0))
    } else { seconds }
}

// Widget actions: 0 wait, 1 request duration, 2 request playback,
// 3 reload once, 4 recover on another service, 5 reset the paused timer.
#[unsafe(no_mangle)]
pub extern "C" fn widget_action(active: bool, started: bool, ready: bool, playing: bool,
    reloaded: bool, elapsed: f64, last_play: f64, error: bool) -> u32 {
    if !active || (started && !error) { return 0; }
    if !playing { return 5; }
    if error || elapsed >= if reloaded { 6500.0 } else { 4500.0 } {
        return if started || reloaded { 4 } else { 3 };
    }
    if !ready { return 1; }
    if last_play >= 950.0 { 2 } else { 0 }
}

#[unsafe(no_mangle)]
pub extern "C" fn widget_progress(started: bool, playing: bool, seek: bool, ms: f64, target: f64) -> u32 {
    if !ms.is_finite() || ms < 0.0 {return 0;}
    if started {return 1;}
    if target > 1.0 && ms + 1000.0 < target * 1000.0 {return 3;}
    if seek {return 1;}
    if playing && ms > 0.0 {2} else {0}
}
