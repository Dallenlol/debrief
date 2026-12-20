//! Which process to capture for "This app only" when the app plays its audio from a WebView2.

pub struct Proc {
    pub pid: u32,
    pub parent: u32,
    /// Executable base name.
    pub name: String,
}

/// New Teams plays calls from its WebView2 child, and Windows leaves that child out of the
/// process tree it captures for `ms-teams.exe`, which records pure silence (issue #12).
/// Every other app is captured as picked.
// shortcut: takes the first WebView2 child; capture and mix several if Teams ever runs more than one per window process.
pub fn capture_pid(pid: u32, procs: &[Proc]) -> u32 {
    let is = |p: &Proc, name: &str| p.name.eq_ignore_ascii_case(name);
    if !procs.iter().any(|p| p.pid == pid && is(p, "ms-teams.exe")) {
        return pid;
    }
    procs.iter().find(|p| p.parent == pid && is(p, "msedgewebview2.exe")).map_or(pid, |p| p.pid)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(pid: u32, parent: u32, name: &str) -> Proc {
        Proc { pid, parent, name: name.into() }
    }

    #[test]
    fn teams_audio_comes_from_its_own_webview() {
        let procs = [
            p(10, 1, "ms-teams.exe"),
            p(11, 10, "ms-teams.exe"),
            p(20, 30, "msedgewebview2.exe"), // another app's WebView2
            p(12, 10, "msedgewebview2.exe"),
            p(13, 12, "msedgewebview2.exe"), // its audio service: inside 12's tree
            p(30, 1, "outlook.exe"),
        ];
        assert_eq!(capture_pid(10, &procs), 12);
        assert_eq!(capture_pid(30, &procs), 30, "other WebView2 hosts are captured as picked");
        assert_eq!(capture_pid(10, &procs[..3]), 10, "no WebView2 child: capture Teams itself");
        assert_eq!(capture_pid(99, &procs), 99);
    }
}
