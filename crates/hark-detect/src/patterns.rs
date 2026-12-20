use regex::Regex;
use serde::{Deserialize, Serialize};

/// A visible top-level window, as seen by the OS.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WindowInfo {
    /// Lower-cased executable base name (Windows) or app owner name (macOS).
    pub process: String,
    pub title: String,
    /// Native window handle (Windows HWND); 0 when unknown.
    #[serde(default)]
    pub hwnd: isize,
    /// Owning process id; 0 when unknown.
    #[serde(default)]
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Pattern {
    pub app: String,
    pub label: String,
    #[serde(default)]
    pub process: Vec<String>,
    #[serde(default)]
    pub title_any: Vec<String>,
    #[serde(default)]
    pub title_regex: Option<String>,
    /// Titles matching this never count, even when `title_any`/`title_regex` match
    /// (e.g. Teams' Chat and Activity tabs, which share the `| Microsoft Teams` suffix).
    #[serde(default)]
    pub title_exclude_regex: Option<String>,
    /// Titles only a window with a call in it has (see `Detected::in_call`).
    #[serde(default)]
    pub call_regex: Option<String>,
    /// Titles of a join screen: the call may still not happen.
    #[serde(default)]
    pub lobby_regex: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Detected {
    pub app: String,
    pub label: String,
    pub title: String,
    /// 1.0 for an app/window match, 0.5 for the audio-activity fallback.
    pub confidence: f32,
    /// Native handle of the matched window (Windows), 0 otherwise.
    #[serde(default)]
    pub hwnd: isize,
    /// The title belongs to a call, not just to the meeting app being open.
    #[serde(default)]
    pub in_call: bool,
}

#[derive(Debug, Deserialize)]
struct PatternFile {
    #[serde(default)]
    pattern: Vec<Pattern>,
}

#[derive(Debug, thiserror::Error)]
pub enum PatternError {
    #[error("invalid patterns toml: {0}")]
    Toml(#[from] toml::de::Error),
    #[error("invalid regex in pattern '{0}': {1}")]
    Regex(String, regex::Error),
}

struct Compiled {
    pattern: Pattern,
    process: Vec<String>,
    title_any: Vec<String>,
    regex: Option<Regex>,
    exclude: Option<Regex>,
    call: Option<Regex>,
    lobby: Option<Regex>,
}

pub struct PatternSet {
    items: Vec<Compiled>,
}

const BUILTIN: &str = include_str!("../patterns.toml");

impl PatternSet {
    pub fn builtin() -> PatternSet {
        Self::from_toml(BUILTIN).expect("built-in patterns.toml is valid")
    }

    pub fn from_toml(s: &str) -> Result<PatternSet, PatternError> {
        let file: PatternFile = toml::from_str(s)?;
        Self::from_patterns(file.pattern)
    }

    pub fn from_patterns(patterns: Vec<Pattern>) -> Result<PatternSet, PatternError> {
        let mut items = Vec::with_capacity(patterns.len());
        for p in patterns {
            let compile = |r: &Option<String>| match r {
                Some(r) => Regex::new(r).map(Some).map_err(|e| PatternError::Regex(p.app.clone(), e)),
                None => Ok(None),
            };
            let regex = compile(&p.title_regex)?;
            let exclude = compile(&p.title_exclude_regex)?;
            let call = compile(&p.call_regex)?;
            let lobby = compile(&p.lobby_regex)?;
            items.push(Compiled {
                process: p.process.iter().map(|s| s.to_lowercase()).collect(),
                title_any: p.title_any.iter().map(|s| s.to_lowercase()).collect(),
                regex,
                exclude,
                call,
                lobby,
                pattern: p,
            });
        }
        Ok(PatternSet { items })
    }

    /// User-defined patterns take priority over built-ins.
    pub fn merge_user(&mut self, extra: PatternSet) {
        let mut items = extra.items;
        items.append(&mut self.items);
        self.items = items;
    }

    pub fn patterns(&self) -> impl Iterator<Item = &Pattern> {
        self.items.iter().map(|c| &c.pattern)
    }

    /// First pattern (in priority order) that matches any window.
    pub fn match_windows(&self, windows: &[WindowInfo]) -> Option<Detected> {
        self.match_all(windows).into_iter().next()
    }

    /// Every matching window, at most once each, in pattern priority order.
    pub fn match_all(&self, windows: &[WindowInfo]) -> Vec<Detected> {
        let mut claimed = vec![false; windows.len()];
        let mut out = Vec::new();
        for c in &self.items {
            for (i, w) in windows.iter().enumerate() {
                if !claimed[i] && c.matches(w) {
                    claimed[i] = true;
                    out.push(Detected {
                        app: c.pattern.app.clone(),
                        label: c.pattern.label.clone(),
                        title: w.title.clone(),
                        confidence: 1.0,
                        hwnd: w.hwnd,
                        in_call: c.call.as_ref().is_some_and(|r| r.is_match(&w.title))
                            && !c.lobby.as_ref().is_some_and(|r| r.is_match(&w.title)),
                    });
                }
            }
        }
        out
    }

    /// A window of `app` with a call in it, if one is open.
    pub fn call_window(&self, app: &str, windows: &[WindowInfo]) -> Option<isize> {
        self.match_all(windows).into_iter().find(|d| d.in_call && d.app == app).map(|d| d.hwnd)
    }
}

impl Compiled {
    fn matches(&self, w: &WindowInfo) -> bool {
        if w.title.trim().is_empty() {
            return false;
        }
        let proc_lc = w.process.to_lowercase();
        let proc_ok = self.process.is_empty() || self.process.iter().any(|p| proc_lc.contains(p.as_str()));
        if !proc_ok {
            return false;
        }
        if self.exclude.as_ref().is_some_and(|r| r.is_match(&w.title)) {
            return false;
        }
        let title_lc = w.title.to_lowercase();
        let any_ok = self.title_any.iter().any(|t| title_lc.contains(t.as_str()));
        let re_ok = self.regex.as_ref().map(|r| r.is_match(&w.title)).unwrap_or(false);
        if self.title_any.is_empty() && self.regex.is_none() {
            // Process-only pattern.
            return true;
        }
        any_ok || re_ok
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn w(p: &str, t: &str) -> WindowInfo {
        WindowInfo { process: p.into(), title: t.into(), hwnd: 0, pid: 0 }
    }

    #[test]
    fn matches_zoom_by_process_and_title() {
        let p = PatternSet::builtin();
        let d = p.match_windows(&[w("zoom.exe", "Zoom Meeting")]).unwrap();
        assert_eq!(d.app, "zoom");
        assert_eq!(d.confidence, 1.0);
    }

    #[test]
    fn browser_without_meet_title_does_not_match() {
        let p = PatternSet::builtin();
        assert!(p.match_windows(&[w("chrome.exe", "Inbox - Gmail")]).is_none());
    }

    #[test]
    fn meet_tab_matches() {
        let p = PatternSet::builtin();
        assert_eq!(p.match_windows(&[w("msedge.exe", "Meet - abc-defg-hij - Microsoft Edge")]).unwrap().app, "meet");
    }

    #[test]
    fn teams_regex_and_discord_voice() {
        let p = PatternSet::builtin();
        assert_eq!(p.match_windows(&[w("ms-teams.exe", "Weekly sync | Microsoft Teams")]).unwrap().app, "teams");
        assert_eq!(p.match_windows(&[w("discord.exe", "#general | Discord")]).unwrap().app, "discord");
        assert!(p.match_windows(&[w("discord.exe", "Discord")]).is_none());
    }

    #[test]
    fn user_patterns_take_priority_and_empty_titles_ignored() {
        let mut p = PatternSet::builtin();
        let user = PatternSet::from_toml(
            r#"[[pattern]]
app = "custom"
label = "My Tool"
process = ["chrome"]
title_any = ["Meet - "]
"#,
        )
        .unwrap();
        p.merge_user(user);
        assert_eq!(p.match_windows(&[w("chrome.exe", "Meet - xyz")]).unwrap().app, "custom");
        assert!(p.match_windows(&[w("zoom.exe", "   ")]).is_none());
    }

    #[test]
    fn browser_and_extra_apps() {
        let p = PatternSet::builtin();
        let cases = [
            ("chrome.exe", "Zoom Meeting - app.zoom.us - Google Chrome", "zoom"),
            ("firefox.exe", "Weekly sync | Microsoft Teams - teams.microsoft.com", "teams"),
            ("brave.exe", "Whereby - Meeting room", "whereby"),
            ("chrome.exe", "Jitsi Meet - Standup", "jitsi"),
            ("zoom.exe", "Reunión de Zoom", "zoom"),
            ("msedge.exe", "Meet – abc-defg-hij", "meet"),
            ("whatsapp.exe", "Voice call with Sam", "whatsapp"),
            ("signal.exe", "Signal call", "signal"),
            ("ringcentral.exe", "RingCentral Video", "ringcentral"),
            ("chrome.exe", "GoTo Meeting - app.goto.com/meeting/123", "gotomeeting"),
        ];
        for (proc_, title, app) in cases {
            assert_eq!(p.match_windows(&[w(proc_, title)]).map(|d| d.app), Some(app.to_string()), "{proc_} / {title}");
        }
        assert!(p.match_windows(&[w("whatsapp.exe", "WhatsApp")]).is_none());
        assert!(p.match_windows(&[w("chrome.exe", "Teams pricing - Google Chrome")]).is_none());
    }

    #[test]
    fn teams_tabs_are_not_calls() {
        // Titles from issue #2 (new Teams, 2026).
        let p = PatternSet::builtin();
        for t in [
            "Chat | Sam Lee | Microsoft Teams",
            "(3) Chat | Sam Lee | Microsoft Teams",
            "Activity | Feed | Microsoft Teams",
            "Search | Microsoft Teams",
            "Calendar | Microsoft Teams",
            "Calls | Microsoft Teams",
            // A toast notification's window carries only the app name (issue #7).
            "Microsoft Teams",
            "Kalender | Microsoft Teams",
            "Équipes | Microsoft Teams",
        ] {
            assert!(p.match_windows(&[w("ms-teams.exe", t)]).is_none(), "{t}");
        }
        assert!(p.match_windows(&[w("msedge.exe", "Chat | Sam Lee | Microsoft Teams - Microsoft Edge")]).is_none());
        for t in ["Meeting join | Q4 planning | Microsoft Teams", "Q4 planning | Microsoft Teams", "Chat about pricing | Microsoft Teams"] {
            assert_eq!(p.match_windows(&[w("ms-teams.exe", t)]).map(|d| d.app), Some("teams".to_string()), "{t}");
        }
    }

    #[test]
    fn only_call_windows_count_as_in_call() {
        let p = PatternSet::builtin();
        let in_call = |proc_: &str, title: &str| p.match_windows(&[w(proc_, title)]).expect(title).in_call;
        for (proc_, title) in [
            ("zoom.exe", "Zoom Meeting"),
            ("ms-teams.exe", "Q4 planning | Microsoft Teams"),
            ("msedge.exe", "Q4 planning | Microsoft Teams - Microsoft Edge"),
            ("chrome.exe", "Meet - abc-defg-hij - Google Chrome"),
            ("slack.exe", "Huddle in #general"),
        ] {
            assert!(in_call(proc_, title), "{title}");
        }
        // Offered with the ordinary popup, but never auto-started: these are open outside calls.
        for (proc_, title) in [
            ("zoom.exe", "Zoom Workplace"),
            ("ms-teams.exe", "Meeting join | Q4 planning | Microsoft Teams"),
            ("chrome.exe", "Google Meet - Google Chrome"),
            ("discord.exe", "#general | Discord"),
            ("webex.exe", "Webex"),
            ("facetime", "FaceTime"),
        ] {
            assert!(!in_call(proc_, title), "{title}");
        }
    }

    #[test]
    fn call_window_follows_the_app_not_its_other_windows() {
        let p = PatternSet::builtin();
        let win = |process: &str, title: &str, hwnd| WindowInfo { hwnd, ..w(process, title) };
        let open = [
            win("ms-teams.exe", "Chat | Someone | Microsoft Teams", 1),
            win("zoom.exe", "Zoom Workplace", 2),
            win("ms-teams.exe", "Q4 planning | Microsoft Teams", 3),
        ];
        assert_eq!(p.call_window("teams", &open), Some(3));
        assert_eq!(p.call_window("teams", &open[..2]), None);
        assert_eq!(p.call_window("zoom", &open), None);
    }

    #[test]
    fn match_all_returns_each_window_once() {
        let p = PatternSet::builtin();
        let all = p.match_all(&[
            w("chrome.exe", "Inbox - Gmail"),
            w("ms-teams.exe", "Meeting join | Q4 planning | Microsoft Teams"),
            w("ms-teams.exe", "Q4 planning | Microsoft Teams"),
            w("zoom.exe", "Zoom Meeting"),
        ]);
        let titles: Vec<_> = all.iter().map(|d| d.title.as_str()).collect();
        assert_eq!(titles, ["Zoom Meeting", "Meeting join | Q4 planning | Microsoft Teams", "Q4 planning | Microsoft Teams"]);
    }

    #[test]
    fn bad_regex_is_an_error() {
        let r = PatternSet::from_toml("[[pattern]]\napp='x'\nlabel='x'\ntitle_regex='('\n");
        assert!(matches!(r, Err(PatternError::Regex(_, _))));
    }
}
