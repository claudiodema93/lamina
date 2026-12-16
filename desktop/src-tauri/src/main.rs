// No console window next to the app in release builds on Windows
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::path::BaseDirectory;
use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_shell::ShellExt;

/// The engine process, kept so it is stopped when the app quits.
struct Engine(Mutex<Option<CommandChild>>);

/// `name` in `dir`, as "name (1).ext", "name (2).ext"… when taken: a download never overwrites a file.
fn free_path(dir: &Path, name: &Path) -> PathBuf {
    let stem = name.file_stem().unwrap_or_default().to_string_lossy();
    let ext = name.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let mut p = dir.join(name);
    for n in 1.. {
        if !p.exists() {
            break;
        }
        p = dir.join(format!("{stem} ({n}){ext}"));
    }
    p
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Engine(Mutex::new(None)))
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            let exe = format!("engine/lamina-engine{}", std::env::consts::EXE_SUFFIX);
            let (mut rx, child) = app
                .shell()
                .command(app.path().resolve(exe, BaseDirectory::Resource)?)
                .args([data.to_string_lossy().to_string(), "--exit-with-stdin".into()])
                .spawn()?;
            *app.state::<Engine>().0.lock().unwrap() = Some(child);
            // The page saves its exports as <a download> links: the webview needs to be told where they go
            let downloads = app.path().download_dir()?;
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Lamina")
                .inner_size(1400.0, 900.0)
                .min_inner_size(900.0, 600.0)
                // window.open and target=_blank: the page's own windows (a sheet, the assembly guide, both blob:) open
                // here; a link elsewhere (GitHub, the guides) opens in the user's browser, as from any desktop app
                .on_new_window({
                    let app = app.handle().clone();
                    move |url, _features| {
                        let own = matches!(url.scheme(), "about" | "blob") || url.host_str() == Some("127.0.0.1");
                        if own {
                            return NewWindowResponse::Allow;
                        }
                        let _ = app.opener().open_url(url.as_str(), None::<&str>);
                        NewWindowResponse::Deny
                    }
                })
                .on_download(move |webview, event| {
                    match event {
                        DownloadEvent::Requested { url, destination } => {
                            let name = destination.file_name().map(PathBuf::from).unwrap_or_else(|| "lamina-export".into());
                            *destination = free_path(&downloads, &name);
                            eprintln!("download {url} -> {}", destination.display());
                        }
                        DownloadEvent::Finished { path, success, .. } => {
                            let msg = match (success, path) {
                                (true, Some(p)) => format!("Saved to {}", p.display()),
                                _ => "The download failed".to_string(),
                            };
                            let _ = webview.eval(&format!(
                                "(()=>{{const d=document.createElement('div');d.textContent={msg:?};\
                                 d.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#232429;color:#e6e6e3;border:1px solid #4f8cff;border-radius:6px;padding:8px 14px;font:13px system-ui,sans-serif;z-index:999';\
                                 document.body.appendChild(d);setTimeout(()=>d.remove(),6000)}})()"
                            ));
                        }
                        _ => {}
                    }
                    true
                })
                .build()?;
            tauri::async_runtime::spawn(async move {
                // The engine prints LAMINA_PORT=<n> once it listens; the splash page shows until then
                while let Some(event) = rx.recv().await {
                    match event {
                        CommandEvent::Stdout(line) => {
                            let line = String::from_utf8_lossy(&line);
                            if let Some(port) = line.trim().strip_prefix("LAMINA_PORT=") {
                                if let Ok(url) = format!("http://127.0.0.1:{port}/").parse::<Url>() {
                                    let _ = window.navigate(url);
                                }
                            }
                        }
                        CommandEvent::Stderr(line) => eprintln!("engine: {}", String::from_utf8_lossy(&line).trim_end()),
                        CommandEvent::Terminated(status) => {
                            let msg = format!("The Lamina engine stopped (exit code {:?}). Restart the app.", status.code);
                            let _ = window.eval(&format!("document.body.innerHTML='<div id=msg></div>';msg.textContent={msg:?}"));
                            break;
                        }
                        _ => {}
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Lamina could not start");
    app.run(|app, event| {
        if let RunEvent::Exit = event {
            if let Some(child) = app.state::<Engine>().0.lock().unwrap().take() {
                let _ = child.kill();
            }
        }
    });
}
