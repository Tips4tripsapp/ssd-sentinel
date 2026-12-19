use std::process::Command;

#[test]
fn check_missing_path_values_follow_json_and_plain_error_contracts() {
    for flag in ["--snapshot-dir", "--data-dir", "--smartctl"] {
        let equals = format!("{flag}=");
        let expected = format!("{flag} requires an argument");
        for args in [
            vec!["check", "--json", equals.as_str()],
            vec!["check", flag, "--json"],
            vec!["check", "--json", flag],
            vec!["check", "--json", flag, ""],
        ] {
            let output = Command::new(env!("CARGO_BIN_EXE_ssd-sentinel-cli"))
                .arg("--size-mib=")
                .args(&args)
                .output()
                .expect("run CLI");
            assert_eq!(output.status.code(), Some(3), "{args:?}");
            assert!(output.stderr.is_empty(), "{args:?}");
            let json: serde_json::Value =
                serde_json::from_slice(&output.stdout).expect("valid JSON error");
            assert_eq!(json["status"], "error", "{args:?}");
            assert_eq!(json["exit_code"], 3, "{args:?}");
            assert_eq!(json["error"], expected, "{args:?}");
        }
        for args in [
            vec!["check", equals.as_str()],
            vec!["check", flag],
            vec!["check", flag, ""],
        ] {
            let output = Command::new(env!("CARGO_BIN_EXE_ssd-sentinel-cli"))
                .arg("--size-mib=")
                .args(&args)
                .output()
                .expect("run CLI");
            assert_eq!(output.status.code(), Some(3), "{args:?}");
            assert!(output.stdout.is_empty(), "{args:?}");
            assert_eq!(String::from_utf8_lossy(&output.stderr).trim(), expected);
        }
        let output = Command::new(env!("CARGO_BIN_EXE_ssd-sentinel-cli"))
            .args(["--size-mib=", "status", "--json", equals.as_str()])
            .output()
            .expect("run CLI");
        assert_eq!(output.status.code(), Some(2), "status {flag}");
        assert!(output.stdout.is_empty(), "status {flag}");
        assert_eq!(String::from_utf8_lossy(&output.stderr).trim(), expected);
    }
}
