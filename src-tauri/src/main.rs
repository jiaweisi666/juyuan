#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use reqwest::Client;
use serde::Serialize;
use std::{
    collections::HashSet,
    fs, io,
    net::TcpListener,
    path::{Path, PathBuf},
    process::{Command as StdCommand, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicIsize, Ordering},
        Mutex,
    },
    time::Duration,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Runtime, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};

#[cfg(windows)]
use windows::Win32::{
    Foundation::{CloseHandle, HANDLE},
    System::{
        JobObjects::{
            AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
            SetInformationJobObject, TerminateJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
            JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        },
        Threading::{OpenProcess, PROCESS_SET_QUOTA, PROCESS_TERMINATE},
    },
};

#[derive(Clone, Serialize)]
#[serde(rename_all = "snake_case")]
struct RuntimeConfig {
    base_url: String,
    admin_token: String,
    gateway_port: u16,
    base_port: u16,
    browser_port: u16,
    data_dir: String,
    logs_dir: String,
    error: Option<String>,
}

struct DesktopState {
    runtime: Mutex<Option<RuntimeConfig>>,
    children: Mutex<Vec<(&'static str, CommandChild)>>,
    quitting: AtomicBool,
    job_handle: AtomicIsize,
    data_dir: PathBuf,
    logs_dir: PathBuf,
}

impl DesktopState {
    fn new(data_dir: PathBuf, logs_dir: PathBuf) -> Self {
        Self {
            runtime: Mutex::new(None),
            children: Mutex::new(Vec::new()),
            quitting: AtomicBool::new(false),
            job_handle: AtomicIsize::new(0),
            data_dir,
            logs_dir,
        }
    }
}

#[tauri::command]
fn get_runtime_config(state: State<'_, DesktopState>) -> Result<RuntimeConfig, String> {
    state
        .runtime
        .lock()
        .map_err(|_| "运行时状态锁已损坏".to_string())?
        .clone()
        .ok_or_else(|| "聚元后端尚未就绪".to_string())
}

fn reserve_local_ports(count: usize) -> Result<Vec<u16>, String> {
    let mut listeners = Vec::with_capacity(count);
    let mut ports = HashSet::new();
    while listeners.len() < count {
        let listener = TcpListener::bind(("127.0.0.1", 0))
            .map_err(|error| format!("无法分配本地端口: {error}"))?;
        let port = listener
            .local_addr()
            .map_err(|error| format!("无法读取本地端口: {error}"))?
            .port();
        if ports.insert(port) {
            listeners.push(listener);
        }
    }
    Ok(listeners
        .iter()
        .map(|listener| listener.local_addr().unwrap().port())
        .collect())
}

fn random_token() -> String {
    let mut bytes = [0u8; 32];
    #[cfg(windows)]
    unsafe {
        use windows::Win32::Security::Cryptography::{
            BCryptGenRandom, BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        };
        if BCryptGenRandom(None, &mut bytes, BCRYPT_USE_SYSTEM_PREFERRED_RNG).is_err() {
            panic!("无法生成桌面控制令牌");
        }
    }
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[cfg(windows)]
fn create_kill_on_close_job() -> Result<isize, String> {
    unsafe {
        let job = CreateJobObjectW(None, None)
            .map_err(|error| format!("无法创建进程 Job Object: {error}"))?;
        let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const _,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        )
        .map_err(|error| format!("无法配置进程 Job Object: {error}"))?;
        Ok(job.0 as isize)
    }
}

#[cfg(not(windows))]
fn create_kill_on_close_job() -> Result<isize, String> {
    Ok(0)
}

#[cfg(windows)]
fn assign_pid_to_job(job_raw: isize, pid: u32) {
    if job_raw == 0 || pid == 0 {
        return;
    }
    unsafe {
        let job = HANDLE(job_raw as *mut _);
        if let Ok(process) = OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, false, pid) {
            let _ = AssignProcessToJobObject(job, process);
            let _ = CloseHandle(process);
        }
    }
}

#[cfg(not(windows))]
fn assign_pid_to_job(_job_raw: isize, _pid: u32) {}

#[cfg(windows)]
fn terminate_process_job(job_raw: isize) {
    if job_raw == 0 {
        return;
    }
    unsafe {
        let _ = TerminateJobObject(HANDLE(job_raw as *mut _), 1);
    }
}

#[cfg(not(windows))]
fn terminate_process_job(_job_raw: isize) {}

fn copy_tree(source: &Path, target: &Path) -> io::Result<()> {
    if source.is_file() {
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(source, target)?;
        return Ok(());
    }
    fs::create_dir_all(target)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        copy_tree(&entry.path(), &target.join(entry.file_name()))?;
    }
    Ok(())
}

fn find_legacy_data_dir() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(raw) = std::env::var("JUYUAN_LEGACY_DATA_DIR") {
        if !raw.trim().is_empty() {
            candidates.push(PathBuf::from(raw));
        }
    }
    let mut cursor = std::env::current_exe().ok();
    for _ in 0..8 {
        let Some(path) = cursor else { break };
        let candidate = path.join("backend").join("data");
        if candidate.exists() {
            candidates.push(candidate);
        }
        cursor = path.parent().map(Path::to_path_buf);
    }
    candidates
        .into_iter()
        .find(|path| path.join("gateway.db").exists() || path.join("accounts.json").exists())
}

fn migrate_development_data(app_data_dir: &Path) -> Option<PathBuf> {
    let target = app_data_dir.join("data");
    let source = find_legacy_data_dir();
    if target.join("gateway.db").exists() || target.join("accounts.json").exists() {
        return source;
    }

    if let Some(source) = source.as_ref() {
        if let Err(error) = copy_tree(&source, &target) {
            eprintln!("[desktop] 旧数据迁移失败 source={source:?}: {error}");
            return None;
        }
    }
    source
}

fn migrate_legacy_browser_profile(app_data_dir: &Path, legacy_data: Option<&Path>) {
    let target = app_data_dir.join("browser-profile");
    if target.join("Default").join("Preferences").exists() {
        return;
    }

    let mut candidates = Vec::new();
    if let Ok(raw) = std::env::var("JUYUAN_LEGACY_BROWSER_PROFILE") {
        if !raw.trim().is_empty() {
            candidates.push(PathBuf::from(raw));
        }
    }
    if let Some(data_dir) = legacy_data {
        if let Some(repo_root) = data_dir.parent().and_then(Path::parent) {
            candidates.push(
                repo_root
                    .join("vendor")
                    .join("universal-web-api")
                    .join("chrome_profile"),
            );
        }
    }

    if let Some(source) = candidates.into_iter().find(|path| path.exists()) {
        if let Err(error) = copy_tree(&source, &target) {
            eprintln!("[desktop] 旧浏览器 profile 迁移失败 source={source:?}: {error}");
        }
    }
}

fn find_browser() -> Option<PathBuf> {
    let candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ];
    candidates
        .iter()
        .map(PathBuf::from)
        .find(|path| path.exists())
}

fn launch_browser(app: &AppHandle, browser_port: u16, profile_dir: &Path) -> Result<(), String> {
    let browser = find_browser().ok_or_else(|| {
        "找不到 Edge 或 Chrome。聚元管理界面不依赖外部浏览器，但网页自动化需要受控 Chromium。"
            .to_string()
    })?;
    fs::create_dir_all(profile_dir).map_err(|error| format!("无法创建浏览器数据目录: {error}"))?;

    #[cfg(windows)]
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut command = StdCommand::new(browser);
    command
        .arg(format!("--remote-debugging-port={browser_port}"))
        .arg(format!("--user-data-dir={}", profile_dir.display()))
        .arg("--no-first-run")
        .arg("--no-default-browser-check")
        .arg("--disable-gpu")
        .arg("about:blank")
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let child = command
        .spawn()
        .map_err(|error| format!("受控浏览器启动失败: {error}"))?;
    let state = app.state::<DesktopState>();
    assign_pid_to_job(state.job_handle.load(Ordering::SeqCst), child.id());
    Ok(())
}

async fn wait_http(
    client: &Client,
    url: &str,
    expected_status: u16,
    timeout: Duration,
) -> Result<(), String> {
    let started = std::time::Instant::now();
    let mut last_error = String::new();
    while started.elapsed() < timeout {
        match client.get(url).send().await {
            Ok(response) if response.status().as_u16() == expected_status => return Ok(()),
            Ok(response) => {
                last_error = format!("HTTP {}", response.status());
            }
            Err(error) => last_error = error.to_string(),
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
    Err(format!("等待 {url} 超时: {last_error}"))
}

fn drain_sidecar_events<R: Runtime>(
    app: AppHandle<R>,
    name: &'static str,
    mut receiver: tauri::async_runtime::Receiver<CommandEvent>,
) {
    tauri::async_runtime::spawn(async move {
        let state = app.state::<DesktopState>();
        let log_path = state.logs_dir.join(format!("{name}.sidecar.log"));
        while let Some(event) = receiver.recv().await {
            let text = match event {
                CommandEvent::Stdout(bytes) => Some(String::from_utf8_lossy(&bytes).to_string()),
                CommandEvent::Stderr(bytes) => Some(String::from_utf8_lossy(&bytes).to_string()),
                CommandEvent::Error(error) => Some(format!("sidecar error: {error}")),
                CommandEvent::Terminated(payload) => {
                    Some(format!("sidecar terminated: {payload:?}"))
                }
                _ => None,
            };
            if let Some(text) = text {
                let _ = fs::OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(&log_path)
                    .and_then(|mut file| {
                        use io::Write;
                        writeln!(file, "{text}")
                    });
            }
        }
    });
}

fn spawn_sidecar<R: Runtime>(
    app: &AppHandle<R>,
    name: &'static str,
    sidecar: &str,
    envs: Vec<(String, String)>,
    cwd: &Path,
) -> Result<CommandChild, String> {
    let command = app
        .shell()
        .sidecar(sidecar)
        .map_err(|error| format!("找不到 {sidecar} Sidecar: {error}"))?
        .envs(envs)
        .current_dir(cwd);
    let (receiver, child) = command
        .spawn()
        .map_err(|error| format!("启动 {name} 失败: {error}"))?;
    let state = app.state::<DesktopState>();
    assign_pid_to_job(state.job_handle.load(Ordering::SeqCst), child.pid());
    drain_sidecar_events(app.clone(), name, receiver);
    Ok(child)
}

async fn shutdown_sidecars(app: &AppHandle) {
    let state = app.state::<DesktopState>();
    let (control_token, gateway_port, base_port) = {
        let cfg = state.runtime.lock().ok().and_then(|guard| guard.clone());
        match cfg {
            Some(cfg) => (cfg.admin_token, cfg.gateway_port, cfg.base_port),
            None => (String::new(), 0, 0),
        }
    };
    if !control_token.is_empty() {
        let client = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(3))
            .build();
        if let Ok(client) = client {
            for port in [gateway_port, base_port] {
                if port == 0 {
                    continue;
                }
                let _ = client
                    .post(format!("http://127.0.0.1:{port}/__desktop/shutdown"))
                    .header("x-juyuan-control", &control_token)
                    .send()
                    .await;
            }
        }
    }
    tokio::time::sleep(Duration::from_secs(3)).await;
    if let Ok(mut children) = state.children.lock() {
        for (_, child) in children.drain(..) {
            let _ = child.kill();
        }
    };
    terminate_process_job(state.job_handle.load(Ordering::SeqCst));
}

#[tauri::command]
async fn prepare_for_update(app: AppHandle) -> Result<(), String> {
    let state = app.state::<DesktopState>();
    if state.quitting.swap(true, Ordering::SeqCst) {
        return Err("聚元已经在退出或更新中".to_string());
    }
    shutdown_sidecars(&app).await;
    Ok(())
}

fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn build_main_window<R: Runtime>(app: &AppHandle<R>, success: bool) {
    if app.get_webview_window("main").is_some() {
        return;
    }
    let url = if success {
        WebviewUrl::App("index.html".into())
    } else {
        WebviewUrl::App("startup-error.html".into())
    };
    let builder = WebviewWindowBuilder::new(app, "main", url)
        .title("聚元")
        .inner_size(1180.0, 760.0)
        .min_inner_size(900.0, 600.0)
        .center()
        .visible(true);
    if let Err(error) = builder.build() {
        eprintln!("[desktop] 无法创建主窗口: {error}");
    }
}

async fn start_services(app: AppHandle) {
    let state = app.state::<DesktopState>();
    let data_dir = state.data_dir.clone();
    let logs_dir = state.logs_dir.clone();
    fs::create_dir_all(&data_dir).ok();
    fs::create_dir_all(&logs_dir).ok();
    let legacy_data = migrate_development_data(&data_dir);
    migrate_legacy_browser_profile(&data_dir, legacy_data.as_deref());

    let ports = match reserve_local_ports(3) {
        Ok(ports) => ports,
        Err(error) => {
            *state.runtime.lock().unwrap() = Some(RuntimeConfig {
                base_url: String::new(),
                admin_token: String::new(),
                gateway_port: 0,
                base_port: 0,
                browser_port: 0,
                data_dir: data_dir.display().to_string(),
                logs_dir: logs_dir.display().to_string(),
                error: Some(error),
            });
            build_main_window(&app, false);
            return;
        }
    };
    let gateway_port = ports[0];
    let base_port = ports[1];
    let browser_port = ports[2];
    let control_token = random_token();

    let browser_profile = data_dir.join("browser-profile");
    let vendor_workdir = data_dir.join("runtime").join("universal-web-api");
    let gateway_data = data_dir.join("data");
    fs::create_dir_all(&vendor_workdir).ok();
    fs::create_dir_all(&gateway_data).ok();

    let startup_result: Result<(), String> = async {
        launch_browser(&app, browser_port, &browser_profile)?;

        let base_envs = vec![
            ("APP_HOST".into(), "127.0.0.1".into()),
            ("APP_PORT".into(), base_port.to_string()),
            ("BROWSER_PORT".into(), browser_port.to_string()),
            ("AUTO_UPDATE_ENABLED".into(), "false".into()),
            ("AUTO_OPEN_BROWSER".into(), "false".into()),
            ("UWAPI_DOTENV_OVERRIDE".into(), "0".into()),
            (
                "BROWSER_PROFILE_DIR".into(),
                browser_profile.display().to_string(),
            ),
            ("LOG_DIR".into(), logs_dir.display().to_string()),
            ("LOG_FILE".into(), logs_dir.join("universal-web-api.log").display().to_string()),
            ("JUYUAN_UNIVERSAL_WORKDIR".into(), vendor_workdir.display().to_string()),
            ("JUYUAN_CONTROL_TOKEN".into(), control_token.clone()),
        ];
        let base_child = spawn_sidecar(
            &app,
            "universal-web-api",
            "universal-web-api",
            base_envs,
            &vendor_workdir,
        )?;
        state
            .children
            .lock()
            .map_err(|_| "无法保存底座进程句柄".to_string())?
            .push(("universal-web-api", base_child));

        let client = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(3))
            .build()
            .map_err(|error| format!("无法创建健康检查客户端: {error}"))?;
        wait_http(
            &client,
            &format!("http://127.0.0.1:{base_port}/health"),
            200,
            Duration::from_secs(180),
        )
        .await?;

        let gateway_envs = vec![
            ("GATEWAY_HOST".into(), "127.0.0.1".into()),
            ("GATEWAY_PORT".into(), gateway_port.to_string()),
            ("GATEWAY_DEBUG".into(), "false".into()),
            ("GATEWAY_DATA_DIR".into(), gateway_data.display().to_string()),
            (
                "GATEWAY_BASE_WEB_API_URL".into(),
                format!("http://127.0.0.1:{base_port}"),
            ),
            (
                "GATEWAY_BROWSER_DEBUG_URL".into(),
                format!("http://127.0.0.1:{browser_port}"),
            ),
            ("GATEWAY_REAL_BROWSER_ENABLED".into(), "true".into()),
            (
                "GATEWAY_CORS_ORIGINS".into(),
                "http://tauri.localhost,https://tauri.localhost,http://127.0.0.1:5273,http://localhost:5273".into(),
            ),
            ("GATEWAY_ADMIN_TOKEN".into(), control_token.clone()),
            ("GATEWAY_MOCK_FALLBACK".into(), "false".into()),
            ("JUYUAN_CONTROL_TOKEN".into(), control_token.clone()),
            ("LOG_DIR".into(), logs_dir.display().to_string()),
        ];
        let gateway_child = spawn_sidecar(
            &app,
            "juyuan-gateway",
            "juyuan-gateway",
            gateway_envs,
            &data_dir,
        )?;
        state
            .children
            .lock()
            .map_err(|_| "无法保存网关进程句柄".to_string())?
            .push(("juyuan-gateway", gateway_child));
        wait_http(
            &client,
            &format!("http://127.0.0.1:{gateway_port}/health"),
            200,
            Duration::from_secs(90),
        )
        .await?;
        Ok(())
    }
    .await;

    let error = startup_result.err();
    *state.runtime.lock().unwrap() = Some(RuntimeConfig {
        base_url: format!("http://127.0.0.1:{gateway_port}"),
        admin_token: control_token,
        gateway_port,
        base_port,
        browser_port,
        data_dir: data_dir.display().to_string(),
        logs_dir: logs_dir.display().to_string(),
        error: error.clone(),
    });
    if let Some(error) = &error {
        eprintln!("[desktop] 启动失败: {error}");
    }
    build_main_window(&app, error.is_none());
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
    let hide = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出聚元", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &hide, &quit])?;

    let tray = TrayIconBuilder::with_id("juyuan-tray").tooltip("聚元");
    let tray = if let Some(icon) = app.default_window_icon() {
        tray.icon(icon.clone())
    } else {
        tray
    };

    tray.menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "hide" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }
            "quit" => {
                let state = app.state::<DesktopState>();
                state.quitting.store(true, Ordering::SeqCst);
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    shutdown_sidecars(&app).await;
                    app.exit(0);
                });
            }
            _ => {}
        })
        .build(app)?;
    Ok(())
}

fn main() {
    let data_dir = std::env::var_os("JUYUAN_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            std::env::var_os("LOCALAPPDATA")
                .map(PathBuf::from)
                .unwrap_or_else(std::env::temp_dir)
                .join("Juyuan")
        });
    let logs_dir = data_dir.join("logs");
    let _ = fs::create_dir_all(&logs_dir);
    let job_handle = create_kill_on_close_job().unwrap_or(0);
    let state = DesktopState::new(data_dir, logs_dir);
    state.job_handle.store(job_handle, Ordering::SeqCst);

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_runtime_config,
            prepare_for_update
        ])
        .setup(|app| {
            create_tray(app.handle())?;
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                start_services(handle).await;
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let state = window.state::<DesktopState>();
                if !state.quitting.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("failed to build Juyuan desktop application");

    app.run(|app, event| {
        if let tauri::RunEvent::ExitRequested { api, .. } = event {
            let state = app.state::<DesktopState>();
            if !state.quitting.swap(true, Ordering::SeqCst) {
                api.prevent_exit();
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    shutdown_sidecars(&app).await;
                    app.exit(0);
                });
            }
        }
    });
}
