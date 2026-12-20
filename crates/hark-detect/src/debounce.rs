use crate::Detected;
use std::collections::HashMap;
use std::time::{Duration, Instant};

/// Emits a detection once per window, and again only after that window has been
/// gone for at least `reemit_after`. Windows are keyed by app + handle, so a new
/// call window counts as new even while another window of the same app stays open.
pub struct Debouncer {
    reemit_after: Duration,
    /// Windows we have emitted for, and when each was last seen.
    seen: HashMap<(String, isize), Instant>,
}

impl Debouncer {
    pub fn new(reemit_after: Duration) -> Self {
        Debouncer { reemit_after, seen: HashMap::new() }
    }

    /// Feed every detection from this poll. Returns the first new one, if any,
    /// for the caller to show the popup for.
    pub fn observe(&mut self, now: Instant, dets: &[Detected]) -> Option<Detected> {
        // A brief disappearance doesn't re-trigger: entries expire only once
        // `reemit_after` has elapsed since they were last seen.
        self.seen.retain(|_, last_seen| now.saturating_duration_since(*last_seen) < self.reemit_after);
        let mut fresh = None;
        for d in dets {
            if self.seen.insert((d.app.clone(), d.hwnd), now).is_none() && fresh.is_none() {
                fresh = Some(d.clone());
            }
        }
        fresh
    }

    /// Forget everything (e.g. after a recording ends) so the next sighting emits again.
    pub fn reset(&mut self) {
        self.seen.clear();
    }
}

/// Calls that already had their auto-start, so stopping or cancelling sticks for that call.
/// Separate from `Debouncer`: a window can be seen long before a call starts in it (a Google
/// Meet landing page), and this lives through a recording.
pub struct AutoStartOnce {
    gone_after: Duration,
    seen: HashMap<(String, isize), Instant>,
}

impl AutoStartOnce {
    pub fn new(gone_after: Duration) -> Self {
        AutoStartOnce { gone_after, seen: HashMap::new() }
    }

    /// The first call not handled yet, which then counts as handled.
    pub fn next(&mut self, now: Instant, dets: &[Detected]) -> Option<Detected> {
        let d = dets.iter().find(|d| d.in_call && !self.seen.contains_key(&(d.app.clone(), d.hwnd)))?;
        self.seen.insert((d.app.clone(), d.hwnd), now);
        Some(d.clone())
    }

    /// Count every call open now as handled.
    pub fn skip(&mut self, now: Instant, dets: &[Detected]) {
        self.seen.extend(dets.iter().filter(|d| d.in_call).map(|d| ((d.app.clone(), d.hwnd), now)));
    }

    /// Feed every detection from this poll: calls gone for `gone_after` are forgotten.
    pub fn refresh(&mut self, now: Instant, dets: &[Detected]) {
        for d in dets.iter().filter(|d| d.in_call) {
            if let Some(t) = self.seen.get_mut(&(d.app.clone(), d.hwnd)) {
                *t = now;
            }
        }
        self.seen.retain(|_, last_seen| now.saturating_duration_since(*last_seen) < self.gone_after);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn det(app: &str) -> Detected {
        win(app, 0)
    }

    fn win(app: &str, hwnd: isize) -> Detected {
        Detected { app: app.into(), label: app.into(), title: "t".into(), confidence: 1.0, hwnd, in_call: true }
    }

    #[test]
    fn debouncer_emits_once_until_gone_for_reemit_window() {
        let mut d = Debouncer::new(Duration::from_secs(60));
        let t0 = Instant::now();
        let z = det("zoom");
        assert!(d.observe(t0, std::slice::from_ref(&z)).is_some());
        assert!(d.observe(t0 + Duration::from_secs(2), std::slice::from_ref(&z)).is_none());
        assert!(d.observe(t0 + Duration::from_secs(10), &[]).is_none());
        // Came back within 60 s of last sighting: no re-emit.
        assert!(d.observe(t0 + Duration::from_secs(30), std::slice::from_ref(&z)).is_none());
        assert!(d.observe(t0 + Duration::from_secs(40), &[]).is_none());
        // Gone >= 60 s (last seen at 30 s), back at 110 s: emit again.
        assert!(d.observe(t0 + Duration::from_secs(110), std::slice::from_ref(&z)).is_some());
    }

    #[test]
    fn different_app_emits_immediately_and_reset_works() {
        let mut d = Debouncer::new(Duration::from_secs(60));
        let t0 = Instant::now();
        assert!(d.observe(t0, &[det("zoom")]).is_some());
        assert!(d.observe(t0 + Duration::from_secs(1), &[det("teams")]).is_some());
        assert!(d.observe(t0 + Duration::from_secs(2), &[det("teams")]).is_none());
        d.reset();
        assert!(d.observe(t0 + Duration::from_secs(3), &[det("teams")]).is_some());
    }

    #[test]
    fn auto_start_is_offered_once_per_call() {
        let mut a = AutoStartOnce::new(Duration::from_secs(60));
        let t0 = Instant::now();
        let call = win("teams", 1);
        assert_eq!(a.next(t0, std::slice::from_ref(&call)).unwrap().hwnd, 1);
        // A 40-minute recording, then Stop while the call is still open: no second auto-start.
        for m in 0..40 * 30 {
            a.refresh(t0 + Duration::from_secs(m * 2), std::slice::from_ref(&call));
        }
        let t1 = t0 + Duration::from_secs(2400);
        assert!(a.next(t1, std::slice::from_ref(&call)).is_none());
        // The next call has its own window, even with the first still open.
        assert_eq!(a.next(t1, &[call.clone(), win("teams", 2)]).unwrap().hwnd, 2);
        // Gone for a minute: forgotten.
        a.refresh(t1 + Duration::from_secs(61), &[]);
        assert!(a.next(t1 + Duration::from_secs(61), &[call]).is_some());
    }

    #[test]
    fn auto_start_waits_for_the_call_in_a_window_already_seen() {
        let mut a = AutoStartOnce::new(Duration::from_secs(60));
        let t0 = Instant::now();
        let landing = Detected { in_call: false, ..win("meet", 1) };
        a.skip(t0, std::slice::from_ref(&landing));
        assert!(a.next(t0, std::slice::from_ref(&landing)).is_none());
        assert!(a.next(t0, &[win("meet", 1)]).is_some());
        // Calls joined during a recording are handled, whatever window they moved to.
        a.skip(t0, &[win("teams", 7)]);
        assert!(a.next(t0, &[win("teams", 7)]).is_none());
    }

    #[test]
    fn new_window_of_an_open_app_emits() {
        // Issue #2: Teams stays open all day, then a call window appears.
        let mut d = Debouncer::new(Duration::from_secs(60));
        let t0 = Instant::now();
        let main = win("teams", 1);
        let call = win("teams", 2);
        assert!(d.observe(t0, std::slice::from_ref(&main)).is_some());
        assert!(d.observe(t0 + Duration::from_secs(2), std::slice::from_ref(&main)).is_none());
        let got = d.observe(t0 + Duration::from_secs(4), &[main.clone(), call.clone()]).unwrap();
        assert_eq!(got.hwnd, 2);
        // Both stay visible: nothing new, whichever order they come in.
        assert!(d.observe(t0 + Duration::from_secs(6), &[call, main]).is_none());
    }
}
