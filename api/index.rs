use base64::{
    engine::general_purpose::{STANDARD as BASE64, URL_SAFE_NO_PAD as BASE64URL},
    Engine as _,
};
use bytes::Bytes;
use chrono::{DateTime, Utc};
use hmac::{Hmac, Mac};
use http::StatusCode;
use http_body_util::BodyExt;
use lettre::{
    message::Mailbox,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};
use rand::RngCore;
use scrypt::{scrypt, Params as ScryptParams};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::Sha256;
use sqlx::{
    postgres::{PgConnectOptions, PgPoolOptions},
    PgPool, Row,
};
use std::{
    collections::HashMap,
    env,
    path::Path,
    str::FromStr,
    sync::{OnceLock, RwLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use subtle::ConstantTimeEq;
use tokio::sync::OnceCell;
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

type HmacSha256 = Hmac<Sha256>;

const SESSION_TTL_MS: u128 = 2 * 60 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS: i64 = 5;
const MAX_GLOBAL_LOGIN_ATTEMPTS: i64 = 20;
const LOCKOUT_MS: i64 = 15 * 60 * 1000;
const PUBLIC_ORDER_WINDOW_MS: i64 = 10 * 60 * 1000;
const PUBLIC_ORDER_MAX_REQ: i64 = 5;
const MEM_CACHE_TTL_MS: u128 = 45_000;

const DEFAULT_SUPABASE_BUCKET: &str = "game-images";

static HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static RAW_MEM_CACHE: OnceLock<RwLock<HashMap<String, (u128, Bytes)>>> = OnceLock::new();
static DB_POOL: OnceCell<PgPool> = OnceCell::const_new();

fn client() -> &'static reqwest::Client {
    HTTP_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .pool_idle_timeout(Duration::from_secs(60))
            .build()
            .expect("http client")
    })
}

fn mem_cache() -> &'static RwLock<HashMap<String, (u128, Bytes)>> {
    RAW_MEM_CACHE.get_or_init(|| RwLock::new(HashMap::new()))
}

fn mem_get(key: &str) -> Option<Bytes> {
    let guard = mem_cache().read().ok()?;
    let (ts, bytes) = guard.get(key)?;
    if now_ms().saturating_sub(*ts) <= MEM_CACHE_TTL_MS {
        Some(bytes.clone())
    } else {
        None
    }
}

fn mem_set(key: &str, bytes: Bytes) {
    if let Ok(mut guard) = mem_cache().write() {
        guard.insert(key.to_string(), (now_ms(), bytes));
    }
}

fn mem_del(key: &str) {
    if let Ok(mut guard) = mem_cache().write() {
        guard.remove(key);
    }
}

async fn db() -> Result<&'static PgPool, String> {
    DB_POOL
        .get_or_try_init(|| async {
            let db_url = env::var("DATABASE_URL")
                .map_err(|_| "DATABASE_URL belum dikonfigurasi di environment.".to_string())?;
            let opts = PgConnectOptions::from_str(db_url.trim())
                .map_err(|e| format!("Format DATABASE_URL tidak valid: {}", e))?
                // Required for Supabase PgBouncer Transaction Pooler (:6543)
                .statement_cache_capacity(0);
            PgPoolOptions::new()
                .max_connections(3)
                .min_connections(0)
                .acquire_timeout(Duration::from_secs(10))
                .idle_timeout(Duration::from_secs(30))
                .connect_with(opts)
                .await
                .map_err(|e| format!("Gagal terhubung ke PostgreSQL: {}", e))
        })
        .await
}

fn pg_query<'q>(sql: &'q str) -> sqlx::query::Query<'q, sqlx::Postgres, sqlx::postgres::PgArguments> {
    sqlx::query(sql).persistent(false)
}

fn supabase_url() -> Result<String, String> {
    env::var("SUPABASE_URL")
        .ok()
        .map(|s| s.trim().trim_end_matches('/').to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "SUPABASE_URL belum dikonfigurasi di environment.".to_string())
}

fn supabase_key() -> Result<String, String> {
    env::var("SUPABASE_ANON_KEY")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "SUPABASE_ANON_KEY belum dikonfigurasi di environment.".to_string())
}

fn supabase_bucket() -> String {
    env::var("SUPABASE_BUCKET")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_SUPABASE_BUCKET.to_string())
}

fn order_recipient_email() -> Option<String> {
    env::var("ORDER_RECIPIENT_EMAIL")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn session_secret() -> Result<String, String> {
    env::var("ADMIN_SESSION_SECRET")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "ADMIN_SESSION_SECRET belum dikonfigurasi di environment.".to_string())
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

// ---------- PostgreSQL Data Access Helpers ----------

#[derive(Serialize, Deserialize)]
struct GameDto {
    id: String,
    no: i64,
    name: String,
    #[serde(rename = "sizeGB")]
    size_gb: f64,
    #[serde(rename = "displaySize")]
    display_size: String,
    #[serde(rename = "imageUrl", skip_serializing_if = "Option::is_none")]
    image_url: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct HarddiskDto {
    id: String,
    name: String,
    #[serde(rename = "capacityGB")]
    capacity_gb: f64,
    note: String,
}

#[derive(Serialize)]
struct OrderDto {
    #[serde(rename = "orderId")]
    order_id: String,
    #[serde(rename = "senderName")]
    sender_name: String,
    #[serde(rename = "senderPhone")]
    sender_phone: String,
    harddisk: String,
    #[serde(rename = "gameCount")]
    game_count: f64,
    #[serde(rename = "totalSizeGB")]
    total_size_gb: f64,
    method: String,
    #[serde(rename = "createdAt")]
    created_at: String,
}

struct AdminRecord {
    salt: String,
    hash: String,
    token_version: u64,
}

struct SmtpRecord {
    email: String,
    app_password: String,
}

async fn fetch_games_bytes(bypass_cache: bool) -> Result<Bytes, String> {
    if !bypass_cache {
        if let Some(cached) = mem_get("games") {
            return Ok(cached);
        }
    }
    let pool = db().await?;
    let rows = pg_query(
        "SELECT id, no, name, size_gb, display_size, image_url \
         FROM public.games ORDER BY sort_order ASC, no ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| format!("DB error (games): {}", e))?;

    let list: Vec<GameDto> = rows
        .into_iter()
        .map(|r| GameDto {
            id: r.get("id"),
            no: r.get("no"),
            name: r.get("name"),
            size_gb: r.get("size_gb"),
            display_size: r.get("display_size"),
            image_url: r.get("image_url"),
        })
        .collect();

    let bytes = Bytes::from(serde_json::to_vec(&list).map_err(|e| e.to_string())?);
    mem_set("games", bytes.clone());
    Ok(bytes)
}

async fn fetch_harddisks_bytes(bypass_cache: bool) -> Result<Bytes, String> {
    if !bypass_cache {
        if let Some(cached) = mem_get("harddisks") {
            return Ok(cached);
        }
    }
    let pool = db().await?;
    let rows = pg_query(
        "SELECT id, name, capacity_gb, note \
         FROM public.harddisks ORDER BY sort_order ASC, created_at ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| format!("DB error (harddisks): {}", e))?;

    let list: Vec<HarddiskDto> = rows
        .into_iter()
        .map(|r| HarddiskDto {
            id: r.get("id"),
            name: r.get("name"),
            capacity_gb: r.get("capacity_gb"),
            note: r.get("note"),
        })
        .collect();

    let bytes = Bytes::from(serde_json::to_vec(&list).map_err(|e| e.to_string())?);
    mem_set("harddisks", bytes.clone());
    Ok(bytes)
}

async fn fetch_admin_record() -> Result<Option<AdminRecord>, String> {
    let pool = db().await?;
    let row = pg_query("SELECT salt, hash, token_version FROM public.admin_config WHERE id = 1")
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("DB error (admin): {}", e))?;
    Ok(row.map(|r| AdminRecord {
        salt: r.get("salt"),
        hash: r.get("hash"),
        token_version: r.get::<i64, _>("token_version").max(1) as u64,
    }))
}

async fn fetch_smtp_record() -> Result<Option<SmtpRecord>, String> {
    let pool = db().await?;
    let row = pg_query("SELECT email, app_password FROM public.smtp_config WHERE id = 1")
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("DB error (smtp): {}", e))?;
    Ok(row.map(|r| SmtpRecord {
        email: r.get("email"),
        app_password: r.get("app_password"),
    }))
}

async fn fetch_maintenance_active() -> Result<bool, String> {
    let pool = db().await?;
    let row = pg_query("SELECT value FROM public.app_settings WHERE key = 'maintenance'")
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("DB error (maintenance): {}", e))?;
    Ok(row
        .and_then(|r| r.get::<Value, _>("value")["active"].as_bool())
        .unwrap_or(false))
}

async fn insert_order(
    order_id: &str,
    sender_name: &str,
    sender_phone: &str,
    harddisk: &str,
    game_count: f64,
    total_size_gb: f64,
    method: &str,
) -> Result<OrderDto, String> {
    let pool = db().await?;
    let now = Utc::now();
    pg_query(
        "INSERT INTO public.orders (order_id, sender_name, sender_phone, harddisk, game_count, total_size_gb, method, created_at) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(order_id)
    .bind(sender_name)
    .bind(sender_phone)
    .bind(harddisk)
    .bind(game_count)
    .bind(total_size_gb)
    .bind(method)
    .bind(now)
    .execute(pool)
    .await
    .map_err(|e| format!("DB error (insert order): {}", e))?;

    Ok(OrderDto {
        order_id: order_id.to_string(),
        sender_name: sender_name.to_string(),
        sender_phone: sender_phone.to_string(),
        harddisk: harddisk.to_string(),
        game_count,
        total_size_gb,
        method: method.to_string(),
        created_at: now.to_rfc3339(),
    })
}

// ---------- Auth, Crypto & Helpers ----------

fn hash_password(password: &str, salt_hex: Option<&str>) -> Result<(String, String), String> {
    let salt_bytes = match salt_hex {
        Some(h) => hex::decode(h).map_err(|e| e.to_string())?,
        None => {
            let mut b = vec![0u8; 16];
            rand::thread_rng().fill_bytes(&mut b);
            b
        }
    };
    let params = ScryptParams::new(14, 8, 1, 64).map_err(|e| e.to_string())?;
    let mut derived = [0u8; 64];
    scrypt(password.as_bytes(), &salt_bytes, &params, &mut derived).map_err(|e| e.to_string())?;
    Ok((hex::encode(&salt_bytes), hex::encode(derived)))
}

fn verify_password(password: &str, stored: &AdminRecord) -> bool {
    let Ok((_, computed_hex)) = hash_password(password, Some(&stored.salt)) else {
        return false;
    };
    let Ok(a) = hex::decode(&computed_hex) else { return false };
    let Ok(b) = hex::decode(&stored.hash) else { return false };
    a.len() == b.len() && bool::from(a.ct_eq(&b))
}

fn sign_session_token(secret: &str, token_version: u64) -> String {
    let exp = now_ms() + SESSION_TTL_MS;
    let payload_json = json!({ "exp": exp as u64, "ver": token_version }).to_string();
    let payload = BASE64URL.encode(payload_json.as_bytes());
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("hmac");
    mac.update(payload.as_bytes());
    let sig = BASE64URL.encode(mac.finalize().into_bytes());
    format!("{}.{}", payload, sig)
}

fn verify_session_token(token: &str, secret: &str, expected_version: u64) -> bool {
    let Some((payload, sig)) = token.split_once('.') else {
        return false;
    };
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else {
        return false;
    };
    mac.update(payload.as_bytes());
    let expected = BASE64URL.encode(mac.finalize().into_bytes());
    if sig.len() != expected.len() || !bool::from(sig.as_bytes().ct_eq(expected.as_bytes())) {
        return false;
    }
    let Ok(raw) = BASE64URL.decode(payload) else { return false };
    let Ok(val) = serde_json::from_slice::<Value>(&raw) else { return false };
    let ver_ok = val["ver"].as_u64().unwrap_or(1) == expected_version;
    let exp_ok = val["exp"].as_u64().map(|e| (e as u128) > now_ms()).unwrap_or(false);
    ver_ok && exp_ok
}

fn is_strong_password(pw: &str) -> Result<(), &'static str> {
    if pw.len() < 10 {
        return Err("Password minimal 10 karakter.");
    }
    let has_upper = pw.chars().any(|c| c.is_ascii_uppercase());
    let has_lower = pw.chars().any(|c| c.is_ascii_lowercase());
    let has_digit = pw.chars().any(|c| c.is_ascii_digit());
    if !(has_upper && has_lower && has_digit) {
        return Err("Password wajib mengandung huruf besar, huruf kecil, dan angka.");
    }
    let lower = pw.to_lowercase();
    for bad in ["password", "12345678", "admin123", "qwerty123", "kazugames"] {
        if lower.contains(bad) {
            return Err("Password terlalu umum. Gunakan kombinasi yang lebih unik.");
        }
    }
    Ok(())
}

fn is_safe_image_url(u: &str) -> bool {
    let clean = u.trim();
    if clean.is_empty() {
        return true;
    }
    if clean.len() > 1000 {
        return false;
    }
    clean.starts_with("https://") || (clean.starts_with('/') && !clean.starts_with("//"))
}

fn extract_url_host(raw: &str) -> Option<String> {
    let rest = raw
        .strip_prefix("https://")
        .or_else(|| raw.strip_prefix("http://"))?;
    let host_port = rest.split('/').next()?.trim();
    if host_port.is_empty() {
        return None;
    }
    Some(host_port.to_lowercase())
}

fn is_same_origin(host_header: &str, origin_header: &str, referer_header: &str) -> bool {
    let req_host = host_header.trim().to_lowercase();
    if req_host.is_empty() {
        return false;
    }
    let source = if !origin_header.trim().is_empty() {
        origin_header.trim()
    } else if !referer_header.trim().is_empty() {
        referer_header.trim()
    } else {
        return false;
    };
    let Some(src_host) = extract_url_host(source) else {
        return false;
    };
    src_host == req_host
}

fn sanitize_ip_key(ip: &str) -> String {
    ip.chars()
        .take(64)
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') { c } else { '_' })
        .collect()
}

async fn check_rate_limit(key: &str, max_hits: i64, window_ms: i64) -> Result<bool, String> {
    let pool = db().await?;
    let now = now_ms() as i64;
    let row = pg_query("SELECT count, reset_at FROM public.rate_limits WHERE key = $1")
        .bind(key)
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("DB error (rate_limit): {}", e))?;

    let (mut count, mut reset_at) = match row {
        Some(r) => (r.get::<i64, _>("count"), r.get::<i64, _>("reset_at")),
        None => (0, now + window_ms),
    };

    if now >= reset_at {
        count = 0;
        reset_at = now + window_ms;
    }
    if count >= max_hits {
        return Ok(false);
    }

    pg_query(
        "INSERT INTO public.rate_limits (key, count, reset_at, locked_until, updated_at) \
         VALUES ($1, $2, $3, 0, now()) \
         ON CONFLICT (key) DO UPDATE SET count = EXCLUDED.count, reset_at = EXCLUDED.reset_at, updated_at = now()",
    )
    .bind(key)
    .bind(count + 1)
    .bind(reset_at)
    .execute(pool)
    .await
    .map_err(|e| format!("DB error (rate_limit upsert): {}", e))?;

    Ok(true)
}

async fn get_login_rate_state(key: &str) -> Result<(i64, i64), String> {
    let pool = db().await?;
    let row = pg_query("SELECT count, locked_until FROM public.rate_limits WHERE key = $1")
        .bind(key)
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("DB error (login rate): {}", e))?;
    Ok(match row {
        Some(r) => (r.get("count"), r.get("locked_until")),
        None => (0, 0),
    })
}

async fn set_login_rate_state(key: &str, count: i64, locked_until: i64) {
    if let Ok(pool) = db().await {
        let _ = pg_query(
            "INSERT INTO public.rate_limits (key, count, reset_at, locked_until, updated_at) \
             VALUES ($1, $2, 0, $3, now()) \
             ON CONFLICT (key) DO UPDATE SET count = EXCLUDED.count, locked_until = EXCLUDED.locked_until, updated_at = now()",
        )
        .bind(key)
        .bind(count)
        .bind(locked_until)
        .execute(pool)
        .await;
    }
}

async fn delete_rate_key(key: &str) {
    if let Ok(pool) = db().await {
        let _ = pg_query("DELETE FROM public.rate_limits WHERE key = $1")
            .bind(key)
            .execute(pool)
            .await;
    }
}

fn parse_cookie(cookie_header: &str, name: &str) -> Option<String> {
    for part in cookie_header.split(';') {
        if let Some((k, v)) = part.split_once('=') {
            if k.trim() == name {
                let val = v.trim();
                return Some(
                    urlencoding::decode(val)
                        .map(|s| s.into_owned())
                        .unwrap_or_else(|_| val.to_string()),
                );
            }
        }
    }
    None
}

fn generate_order_id() -> String {
    let now = Utc::now();
    let date_part = now.format("%y%m%d");
    let mut b = [0u8; 3];
    rand::thread_rng().fill_bytes(&mut b);
    let rand_hex = hex::encode(b).to_uppercase();
    format!("KZ-{}-{}", date_part, &rand_hex[..4])
}

fn is_valid_email(s: &str) -> bool {
    let parts: Vec<&str> = s.split('@').collect();
    parts.len() == 2 && !parts[0].is_empty() && parts[1].contains('.') && !s.contains(char::is_whitespace)
}

fn parse_size(v: &Value) -> Option<f64> {
    v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse::<f64>().ok()))
}

fn raw_json_resp(status: StatusCode, raw: Vec<u8>, cache_control: &str) -> Result<Response<ResponseBody>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("Content-Type", "application/json; charset=utf-8")
        .header("Cache-Control", cache_control)
        .header("X-Content-Type-Options", "nosniff")
        .header("X-Frame-Options", "SAMEORIGIN")
        .header("X-Powered-By", "KazuGames-Rust-PG")
        .body(ResponseBody::from(raw))?)
}

fn json_resp(status: StatusCode, body: Value, set_cookie: Option<&str>) -> Result<Response<ResponseBody>, Error> {
    let mut builder = Response::builder()
        .status(status)
        .header("Content-Type", "application/json; charset=utf-8")
        .header("Cache-Control", "private, no-store")
        .header("X-Content-Type-Options", "nosniff")
        .header("X-Frame-Options", "SAMEORIGIN")
        .header("X-Powered-By", "KazuGames-Rust-PG");
    if let Some(c) = set_cookie {
        builder = builder.header("Set-Cookie", c);
    }
    Ok(builder.body(ResponseBody::from(body.to_string()))?)
}

fn extract_query_param(query: &str, key: &str) -> Option<String> {
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return Some(
                    urlencoding::decode(&v.replace('+', " "))
                        .map(|s| s.into_owned())
                        .unwrap_or_else(|_| v.to_string()),
                );
            }
        }
    }
    None
}

async fn handler(req: Request) -> Result<Response<ResponseBody>, Error> {
    let method = req.method().as_str().to_uppercase();
    let uri = req.uri().clone();
    let raw_path = uri.path();
    let pathname = raw_path.trim_end_matches('/');
    let pathname = if pathname.is_empty() { "/" } else { pathname }.to_string();
    let query = uri.query().unwrap_or("").to_string();

    let cookie_header = req
        .headers()
        .get("cookie")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let client_ip = req
        .headers()
        .get("cf-connecting-ip")
        .or_else(|| req.headers().get("x-vercel-forwarded-for"))
        .or_else(|| req.headers().get("x-real-ip"))
        .or_else(|| req.headers().get("x-forwarded-for"))
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("unknown")
        .to_string();

    let host_header = req
        .headers()
        .get("host")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let origin_header = req
        .headers()
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let referer_header = req
        .headers()
        .get("referer")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();

    let x_forwarded_proto = req
        .headers()
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let host_only = host_header
        .split(':')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    let is_local_http = !x_forwarded_proto.eq_ignore_ascii_case("https")
        && env::var("VERCEL").is_err()
        && matches!(host_only.as_str(), "localhost" | "127.0.0.1");
    let secure_attr = if is_local_http { "" } else { " Secure;" };

    let cookie_flags = format!(
        "HttpOnly; SameSite=Strict;{} Path=/; Max-Age={}",
        secure_attr,
        SESSION_TTL_MS / 1000
    );

    if matches!(method.as_str(), "POST" | "PUT" | "PATCH" | "DELETE")
        && !is_same_origin(&host_header, &origin_header, &referer_header)
    {
        return json_resp(
            StatusCode::FORBIDDEN,
            json!({ "error": "Permintaan lintas-origin ditolak (CSRF protection)." }),
            None,
        );
    }

    let body: Value = if matches!(method.as_str(), "POST" | "PUT" | "PATCH") {
        let collected = req.into_body().collect().await.map_err(|e| Error::from(e.to_string()))?;
        let bytes = collected.to_bytes();
        if bytes.is_empty() {
            json!({})
        } else {
            match serde_json::from_slice::<Value>(&bytes) {
                Ok(v) => v,
                Err(_) => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Format JSON tidak valid." }), None),
            }
        }
    } else {
        json!({})
    };

    match handle_inner(&method, &pathname, &query, &cookie_header, &client_ip, &cookie_flags, body).await {
        Ok(resp) => Ok(resp),
        Err(msg) => {
            eprintln!("Rust API error on {} {}: {}", method, pathname, msg);
            json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": msg }), None)
        }
    }
}

async fn handle_inner(
    method: &str,
    pathname: &str,
    query: &str,
    cookie_header: &str,
    client_ip: &str,
    cookie_flags: &str,
    body: Value,
) -> Result<Response<ResponseBody>, String> {
    let want_fresh = extract_query_param(query, "fresh").as_deref() == Some("1");

    // Public GET endpoints (PostgreSQL + write-through RAM cache + Edge SWR)
    if method == "GET" && pathname == "/api/maintenance" {
        let active = fetch_maintenance_active().await?;
        let mut admin_bypass = false;
        if active {
            if let Some(tok) = parse_cookie(cookie_header, "kazu_admin_session") {
                if let Ok(secret) = session_secret() {
                    let ver = fetch_admin_record()
                        .await
                        .ok()
                        .flatten()
                        .map(|a| a.token_version)
                        .unwrap_or(1);
                    admin_bypass = verify_session_token(&tok, &secret, ver);
                }
            }
        }
        return raw_json_resp(
            StatusCode::OK,
            serde_json::to_vec(&json!({ "active": active, "adminBypass": admin_bypass }))
                .unwrap_or_else(|_| b"{\"active\":false,\"adminBypass\":false}".to_vec()),
            "private, no-store, no-cache, must-revalidate",
        )
        .map_err(|e| e.to_string());
    }

    if method == "GET" && pathname == "/api/games" {
        let raw = fetch_games_bytes(want_fresh).await?;
        let cc = if want_fresh {
            "private, no-store"
        } else {
            "public, max-age=0, s-maxage=30, stale-while-revalidate=86400"
        };
        return raw_json_resp(StatusCode::OK, raw.to_vec(), cc).map_err(|e| e.to_string());
    }

    if method == "GET" && pathname == "/api/harddisks" {
        let raw = fetch_harddisks_bytes(want_fresh).await?;
        let cc = if want_fresh {
            "private, no-store"
        } else {
            "public, max-age=0, s-maxage=30, stale-while-revalidate=86400"
        };
        return raw_json_resp(StatusCode::OK, raw.to_vec(), cc).map_err(|e| e.to_string());
    }

    if method == "GET" && pathname == "/api/steam-image" {
        let name = extract_query_param(query, "name").unwrap_or_default().trim().to_string();
        if name.is_empty() {
            return json_resp(StatusCode::OK, json!({ "imageUrl": null }), None).map_err(|e| e.to_string());
        }
        let mut image_url: Option<String> = None;
        let ps_url = format!(
            "https://store.playstation.com/store/api/chihiro/00_09_000/tumbler/US/en/999/{}?suggested_size=5&mode=game",
            urlencoding::encode(&name)
        );
        if let Ok(r) = client().get(&ps_url).header("User-Agent", "Mozilla/5.0").send().await {
            if let Ok(val) = r.json::<Value>().await {
                if let Some(links) = val["links"].as_array() {
                    for item in links {
                        if let Some(u) = item["images"][0]["url"].as_str() {
                            if u.contains("vulcan.dl.playstation.net") || u.contains("image.api.playstation.com") {
                                image_url = Some(u.to_string());
                                break;
                            }
                        }
                    }
                }
            }
        }
        if image_url.is_none() {
            let steam_url = format!(
                "https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US",
                urlencoding::encode(&name)
            );
            if let Ok(r) = client().get(&steam_url).header("User-Agent", "Mozilla/5.0").send().await {
                if let Ok(val) = r.json::<Value>().await {
                    if let Some(id) = val["items"][0]["id"].as_u64() {
                        image_url = Some(format!(
                            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/header.jpg",
                            id
                        ));
                    }
                }
            }
        }
        let payload = serde_json::to_vec(&json!({ "imageUrl": image_url })).unwrap_or_else(|_| b"{}".to_vec());
        return raw_json_resp(
            StatusCode::OK,
            payload,
            "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        )
        .map_err(|e| e.to_string());
    }

    // Public POST Order endpoints (rate-limited per IP in PostgreSQL)
    if method == "POST" && pathname == "/api/orders" {
        let rl_key = format!("rl_ord_{}", sanitize_ip_key(client_ip));
        if !check_rate_limit(&rl_key, PUBLIC_ORDER_MAX_REQ, PUBLIC_ORDER_WINDOW_MS).await? {
            return json_resp(
                StatusCode::TOO_MANY_REQUESTS,
                json!({ "error": "Terlalu banyak pengiriman pesanan. Coba lagi dalam beberapa menit." }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let sender_name = body["senderName"].as_str().unwrap_or("").trim();
        let sender_phone = body["senderPhone"].as_str().unwrap_or("").trim();
        if sender_name.is_empty() || sender_phone.is_empty() || sender_name.len() > 120 || sender_phone.len() > 40 {
            return json_resp(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Nama pemesan dan nomor telepon wajib diisi dengan benar." }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let order_id = body["orderId"]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(generate_order_id);

        let entry = insert_order(
            &order_id,
            sender_name,
            sender_phone,
            body["harddisk"].as_str().unwrap_or("-"),
            body["gameCount"].as_f64().unwrap_or(0.0),
            body["totalSizeGB"].as_f64().unwrap_or(0.0),
            body["method"].as_str().unwrap_or("formsubmit"),
        )
        .await?;
        let val = serde_json::to_value(&entry).unwrap_or_else(|_| json!({}));
        return json_resp(StatusCode::CREATED, val, None).map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/send-order" {
        let rl_key = format!("rl_smtp_{}", sanitize_ip_key(client_ip));
        if !check_rate_limit(&rl_key, PUBLIC_ORDER_MAX_REQ, PUBLIC_ORDER_WINDOW_MS).await? {
            return json_resp(
                StatusCode::TOO_MANY_REQUESTS,
                json!({ "error": "Terlalu banyak percobaan pengiriman order. Tunggu beberapa menit." }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let sender_name = body["senderName"].as_str().unwrap_or("").trim();
        let sender_phone = body["senderPhone"].as_str().unwrap_or("").trim();
        let raw_body_len = body["body"].as_str().unwrap_or("").len();
        if sender_name.is_empty() || sender_phone.is_empty() || sender_name.len() > 120 || sender_phone.len() > 40 || raw_body_len > 25_000 {
            return json_resp(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Data pesanan tidak valid atau terlalu panjang." }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let order_id = body["orderId"]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(generate_order_id);
        let subject = body["subject"]
            .as_str()
            .filter(|s| !s.is_empty())
            .map(|s| s.replace(['\r', '\n'], " "))
            .unwrap_or_else(|| format!("[KazuGames] Order #{} - {}", order_id, sender_name));
        let text_body = body["body"].as_str().unwrap_or("").to_string();
        let reply_to = body["senderEmail"].as_str().unwrap_or("").trim();

        let smtp_opt = fetch_smtp_record()
            .await?
            .filter(|s| !s.email.is_empty() && !s.app_password.is_empty());

        let (sent_ok, delivery_method, err_note) = if let Some(smtp) = smtp_opt {
            let recipient = order_recipient_email().unwrap_or_else(|| smtp.email.clone());
            let from_mbox: Mailbox = format!("KazuGames Order <{}>", smtp.email)
                .parse()
                .map_err(|e: lettre::address::AddressError| e.to_string())?;
            let to_mbox: Mailbox = recipient
                .parse()
                .map_err(|e: lettre::address::AddressError| e.to_string())?;

            let mut builder = Message::builder().from(from_mbox).to(to_mbox).subject(subject);
            if is_valid_email(reply_to) {
                if let Ok(rt) = reply_to.parse::<Mailbox>() {
                    builder = builder.reply_to(rt);
                }
            }
            let email_msg = builder.body(text_body).map_err(|e| e.to_string())?;
            let creds = Credentials::new(smtp.email, smtp.app_password);
            let mailer = AsyncSmtpTransport::<Tokio1Executor>::relay("smtp.gmail.com")
                .map_err(|e| e.to_string())?
                .credentials(creds)
                .timeout(Some(Duration::from_secs(15)))
                .build();
            mailer.send(email_msg).await.map_err(|e| format!("SMTP Error: {}", e))?;
            (true, "smtp", None)
        } else if let Some(recipient) = order_recipient_email() {
            let mut fs_payload = json!({
                "_subject": subject,
                "_template": "table",
                "_captcha": "false",
                "ID_Order": order_id,
                "Nama_Pemesan": sender_name,
                "Nomor_Telepon": sender_phone,
                "Email_Pengirim": if reply_to.is_empty() { "-" } else { reply_to },
                "Harddisk_External": body["harddisk"].as_str().unwrap_or("-"),
                "Jumlah_Game": format!("{} game", body["gameCount"].as_u64().unwrap_or(0)),
                "Total_Ukuran": format!("{:.2} GB", body["totalSizeGB"].as_f64().unwrap_or(0.0)),
                "Daftar_Game": body["gameList"].as_str().unwrap_or(&text_body),
                "Catatan": body["notes"].as_str().unwrap_or("-")
            });
            if is_valid_email(reply_to) {
                fs_payload["_replyto"] = json!(reply_to);
            }
            let fs_url = format!("https://formsubmit.co/ajax/{}", recipient);
            match client()
                .post(&fs_url)
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header("Origin", "https://kazugame.my.id")
                .header("Referer", "https://kazugame.my.id/kalkulator")
                .json(&fs_payload)
                .send()
                .await
            {
                Ok(r) if r.status().is_success() => {
                    let v = r.json::<Value>().await.unwrap_or_else(|_| json!({}));
                    let ok = v["success"] != json!("false") && v["success"] != json!(false);
                    if ok {
                        (true, "formsubmit", None)
                    } else {
                        (false, "saved-only", v["message"].as_str().map(String::from))
                    }
                }
                Ok(r) => (false, "saved-only", Some(format!("HTTP {}", r.status().as_u16()))),
                Err(e) => (false, "saved-only", Some(e.to_string())),
            }
        } else {
            (false, "saved-only", Some("Email penerima belum dikonfigurasi.".to_string()))
        };

        let _ = insert_order(
            &order_id,
            sender_name,
            sender_phone,
            body["harddisk"].as_str().unwrap_or("-"),
            body["gameCount"].as_f64().unwrap_or(0.0),
            body["totalSizeGB"].as_f64().unwrap_or(0.0),
            delivery_method,
        )
        .await;

        return json_resp(
            StatusCode::OK,
            json!({
                "sent": sent_ok,
                "saved": true,
                "method": delivery_method,
                "orderId": order_id,
                "note": err_note
            }),
            None,
        )
        .map_err(|e| e.to_string());
    }

    // Auth-aware routes below
    let secret = session_secret()?;
    let admin_doc = fetch_admin_record().await?;
    let current_token_ver = admin_doc.as_ref().map(|a| a.token_version).unwrap_or(1);
    let is_auth = parse_cookie(cookie_header, "kazu_admin_session")
        .map(|t| verify_session_token(&t, &secret, current_token_ver))
        .unwrap_or(false);

    if method == "POST" && pathname == "/api/admin/logout" {
        if is_auth {
            let pool = db().await?;
            let _ = pg_query(
                "UPDATE public.admin_config SET token_version = token_version + 1, updated_at = now() WHERE id = 1",
            )
            .execute(pool)
            .await;
        }
        let clear_cookie = format!(
            "kazu_admin_session=; {} Path=/; Max-Age=0",
            cookie_flags.split("Path=").next().unwrap_or("HttpOnly; SameSite=Strict; Secure;").trim()
        );
        return json_resp(StatusCode::OK, json!({ "ok": true }), Some(&clear_cookie))
            .map_err(|e| e.to_string());
    }

    if method == "GET" && pathname == "/api/admin/status" {
        let initialized = admin_doc.as_ref().map(|a| !a.hash.is_empty()).unwrap_or(false);
        return json_resp(
            StatusCode::OK,
            json!({ "initialized": initialized, "authenticated": is_auth }),
            None,
        )
        .map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/admin/setup" {
        if let Some(ref existing) = admin_doc {
            if !existing.hash.is_empty() {
                return json_resp(
                    StatusCode::FORBIDDEN,
                    json!({ "error": "Admin sudah dikonfigurasi. Silakan login." }),
                    None,
                )
                .map_err(|e| e.to_string());
            }
        }
        let password = body["password"].as_str().unwrap_or("");
        if let Err(msg) = is_strong_password(password) {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": msg }), None).map_err(|e| e.to_string());
        }
        let (salt, hash) = hash_password(password, None)?;
        let pool = db().await?;
        pg_query(
            "INSERT INTO public.admin_config (id, salt, hash, token_version, created_at, updated_at) \
             VALUES (1, $1, $2, 1, now(), now()) \
             ON CONFLICT (id) DO NOTHING",
        )
        .bind(&salt)
        .bind(&hash)
        .execute(pool)
        .await
        .map_err(|e| format!("DB error (admin setup): {}", e))?;

        let token = sign_session_token(&secret, 1);
        let cookie = format!("kazu_admin_session={}; {}", token, cookie_flags);
        return json_resp(
            StatusCode::CREATED,
            json!({ "ok": true, "message": "Password admin berhasil dibuat." }),
            Some(&cookie),
        )
        .map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/admin/login" {
        let rl_key = format!("rl_{}", sanitize_ip_key(client_ip));
        let now = now_ms() as i64;
        let (ip_count, ip_locked) = get_login_rate_state(&rl_key).await?;
        if ip_locked > 0 && now < ip_locked {
            let wait_min = (((ip_locked - now) as f64) / 60000.0).ceil() as u64;
            return json_resp(
                StatusCode::TOO_MANY_REQUESTS,
                json!({ "error": format!("Terlalu banyak percobaan gagal. Coba lagi dalam {} menit.", wait_min.max(1)) }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let (g_count, g_locked) = get_login_rate_state("rl_global_login").await?;
        if g_locked > 0 && now < g_locked {
            let wait_min = (((g_locked - now) as f64) / 60000.0).ceil() as u64;
            return json_resp(
                StatusCode::TOO_MANY_REQUESTS,
                json!({ "error": format!("Login sementara dikunci untuk keamanan. Coba lagi dalam {} menit.", wait_min.max(1)) }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let Some(ref admin) = admin_doc else {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Admin belum di-setup." }), None)
                .map_err(|e| e.to_string());
        };
        if !verify_password(body["password"].as_str().unwrap_or(""), admin) {
            let next_count = ip_count + 1;
            let next_lock = if next_count >= MAX_LOGIN_ATTEMPTS { now + LOCKOUT_MS } else { 0 };
            set_login_rate_state(&rl_key, next_count, next_lock).await;

            let g_next = g_count + 1;
            let g_next_lock = if g_next >= MAX_GLOBAL_LOGIN_ATTEMPTS { now + LOCKOUT_MS } else { 0 };
            set_login_rate_state("rl_global_login", g_next, g_next_lock).await;

            tokio::time::sleep(Duration::from_millis(400)).await;
            return json_resp(StatusCode::UNAUTHORIZED, json!({ "error": "Password admin salah." }), None)
                .map_err(|e| e.to_string());
        }
        delete_rate_key(&rl_key).await;
        delete_rate_key("rl_global_login").await;
        let token = sign_session_token(&secret, current_token_ver);
        let cookie = format!("kazu_admin_session={}; {}", token, cookie_flags);
        return json_resp(StatusCode::OK, json!({ "ok": true }), Some(&cookie)).map_err(|e| e.to_string());
    }

    if !is_auth {
        return json_resp(
            StatusCode::UNAUTHORIZED,
            json!({ "error": "Akses ditolak. Silakan login sebagai Admin." }),
            None,
        )
        .map_err(|e| e.to_string());
    }

    if method == "GET" && pathname == "/api/admin/orders" {
        let pool = db().await?;
        let rows = pg_query(
            "SELECT order_id, sender_name, sender_phone, harddisk, game_count, total_size_gb, method, created_at \
             FROM public.orders ORDER BY created_at DESC LIMIT 500",
        )
        .fetch_all(pool)
        .await
        .map_err(|e| format!("DB error (orders): {}", e))?;

        let list: Vec<OrderDto> = rows
            .into_iter()
            .map(|r| {
                let ts: DateTime<Utc> = r.get("created_at");
                OrderDto {
                    order_id: r.get("order_id"),
                    sender_name: r.get("sender_name"),
                    sender_phone: r.get("sender_phone"),
                    harddisk: r.get("harddisk"),
                    game_count: r.get("game_count"),
                    total_size_gb: r.get("total_size_gb"),
                    method: r.get("method"),
                    created_at: ts.to_rfc3339(),
                }
            })
            .collect();
        let val = serde_json::to_value(&list).unwrap_or_else(|_| json!([]));
        return json_resp(StatusCode::OK, val, None).map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/admin/maintenance" {
        let active = body["active"].as_bool().unwrap_or(false);
        let pool = db().await?;
        pg_query(
            "INSERT INTO public.app_settings (key, value, updated_at) \
             VALUES ('maintenance', $1::jsonb, now()) \
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
        )
        .bind(json!({ "active": active }))
        .execute(pool)
        .await
        .map_err(|e| format!("DB error (maintenance): {}", e))?;

        return json_resp(StatusCode::OK, json!({ "ok": true, "active": active }), None)
            .map_err(|e| e.to_string());
    }

    if method == "GET" && pathname == "/api/admin/smtp" {
        let smtp = fetch_smtp_record().await?;
        let email = smtp.as_ref().map(|s| s.email.as_str()).unwrap_or("");
        let configured = smtp
            .as_ref()
            .map(|s| !s.email.is_empty() && !s.app_password.is_empty())
            .unwrap_or(false);
        return json_resp(
            StatusCode::OK,
            json!({ "configured": configured, "email": email }),
            None,
        )
        .map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/admin/smtp" {
        let email = body["email"].as_str().unwrap_or("").trim();
        let app_password: String = body["appPassword"]
            .as_str()
            .unwrap_or("")
            .chars()
            .filter(|c| !c.is_whitespace())
            .collect();
        if !is_valid_email(email) {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Email Gmail tidak valid." }), None)
                .map_err(|e| e.to_string());
        }
        if app_password.len() < 16 {
            return json_resp(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Google App Password harus 16 karakter (tanpa spasi)." }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let pool = db().await?;
        pg_query(
            "INSERT INTO public.smtp_config (id, email, app_password, updated_at) \
             VALUES (1, $1, $2, now()) \
             ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, app_password = EXCLUDED.app_password, updated_at = now()",
        )
        .bind(email)
        .bind(&app_password)
        .execute(pool)
        .await
        .map_err(|e| format!("DB error (smtp): {}", e))?;

        return json_resp(
            StatusCode::OK,
            json!({ "ok": true, "message": "Pengaturan SMTP Gmail berhasil disimpan." }),
            None,
        )
        .map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/admin/change-password" {
        let Some(ref admin) = admin_doc else {
            return json_resp(StatusCode::UNAUTHORIZED, json!({ "error": "Password saat ini salah." }), None)
                .map_err(|e| e.to_string());
        };
        if !verify_password(body["currentPassword"].as_str().unwrap_or(""), admin) {
            return json_resp(StatusCode::UNAUTHORIZED, json!({ "error": "Password saat ini salah." }), None)
                .map_err(|e| e.to_string());
        }
        let new_pw = body["newPassword"].as_str().unwrap_or("");
        if let Err(msg) = is_strong_password(new_pw) {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": msg }), None).map_err(|e| e.to_string());
        }
        let next_ver = current_token_ver + 1;
        let (salt, hash) = hash_password(new_pw, None)?;
        let pool = db().await?;
        pg_query(
            "UPDATE public.admin_config SET salt = $1, hash = $2, token_version = $3, updated_at = now() WHERE id = 1",
        )
        .bind(&salt)
        .bind(&hash)
        .bind(next_ver as i64)
        .execute(pool)
        .await
        .map_err(|e| format!("DB error (change password): {}", e))?;

        let fresh_token = sign_session_token(&secret, next_ver);
        let fresh_cookie = format!("kazu_admin_session={}; {}", fresh_token, cookie_flags);
        return json_resp(
            StatusCode::OK,
            json!({ "ok": true, "message": "Password admin berhasil diperbarui & semua sesi lama dicabut." }),
            Some(&fresh_cookie),
        )
        .map_err(|e| e.to_string());
    }

    if method == "POST" && pathname == "/api/upload-image" {
        let data_url = body["dataUrl"].as_str().unwrap_or("");
        let raw_name: String = body["filename"]
            .as_str()
            .unwrap_or("game-cover")
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') { c } else { '_' })
            .collect();
        let Some(rest) = data_url.strip_prefix("data:image/") else {
            return json_resp(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP (maks 3MB)." }),
                None,
            )
            .map_err(|e| e.to_string());
        };
        let Some((mime_ext, b64)) = rest.split_once(";base64,") else {
            return json_resp(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP (maks 3MB)." }),
                None,
            )
            .map_err(|e| e.to_string());
        };
        let (ext, ct) = match mime_ext.to_lowercase().as_str() {
            "png" => ("png", "image/png"),
            "jpg" | "jpeg" => ("jpg", "image/jpeg"),
            "webp" => ("webp", "image/webp"),
            _ => {
                return json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "error": "Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP (maks 3MB)." }),
                    None,
                )
                .map_err(|e| e.to_string());
            }
        };
        let Ok(bytes) = BASE64.decode(b64) else {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Data base64 gambar tidak valid." }), None)
                .map_err(|e| e.to_string());
        };
        if bytes.len() > 3_670_016 {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Ukuran gambar maksimal 3.5 MB." }), None)
                .map_err(|e| e.to_string());
        }
        let stem = Path::new(&raw_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("cover");
        let clean_stem: String = stem.chars().take(60).collect();
        let saved_name = format!(
            "upload_{}_{}.{}",
            now_ms(),
            if clean_stem.is_empty() { "cover" } else { &clean_stem },
            ext
        );
        let supa_url = supabase_url()?;
        let supa_key = supabase_key()?;
        let bucket = supabase_bucket();
        let upload_url = format!("{}/storage/v1/object/{}/{}", supa_url, bucket, saved_name);
        let up_res = client()
            .post(&upload_url)
            .header("Authorization", format!("Bearer {}", supa_key))
            .header("apikey", &supa_key)
            .header("Content-Type", ct)
            .header("x-upsert", "true")
            .body(bytes)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !up_res.status().is_success() {
            return json_resp(
                StatusCode::INTERNAL_SERVER_ERROR,
                json!({ "error": "Gagal mengunggah gambar ke Supabase Storage." }),
                None,
            )
            .map_err(|e| e.to_string());
        }
        let public_url = format!("{}/storage/v1/object/public/{}/{}", supa_url, bucket, saved_name);
        return json_resp(StatusCode::CREATED, json!({ "ok": true, "imageUrl": public_url }), None)
            .map_err(|e| e.to_string());
    }

    // Single-row PostgreSQL CRUD for Games
    if method == "POST" && pathname == "/api/games" {
        let name = body["name"].as_str().unwrap_or("").trim();
        let Some(raw_size) = parse_size(&body["size"]) else {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama game dan ukuran valid wajib diisi." }), None)
                .map_err(|e| e.to_string());
        };
        if name.is_empty() || raw_size.is_nan() || raw_size < 0.0 {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama game dan ukuran valid wajib diisi." }), None)
                .map_err(|e| e.to_string());
        }
        let unit = if body["unit"].as_str() == Some("MB") { "MB" } else { "GB" };
        let size_gb = if unit == "MB" {
            (raw_size / 1024.0 * 10000.0).round() / 10000.0
        } else {
            (raw_size * 10000.0).round() / 10000.0
        };
        let display_size = format!("{} {}", raw_size, unit);

        let image_url: Option<String> = body["imageUrl"]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        if let Some(ref img) = image_url {
            if !is_safe_image_url(img) {
                return json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "error": "URL gambar harus diawali https:// atau /." }),
                    None,
                )
                .map_err(|e| e.to_string());
            }
        }

        let pool = db().await?;
        let agg = pg_query(
            "SELECT COALESCE(MAX(no), 0) AS max_no, COALESCE(MIN(sort_order), 0) AS min_sort FROM public.games",
        )
        .fetch_one(pool)
        .await
        .map_err(|e| format!("DB error (game agg): {}", e))?;
        let next_no: i64 = agg.get::<i64, _>("max_no") + 1;
        let next_sort: i64 = agg.get::<i64, _>("min_sort") - 1;
        let new_id = format!("g_{}", now_ms());

        pg_query(
            "INSERT INTO public.games (id, no, name, size_gb, display_size, image_url, sort_order) \
             VALUES ($1, $2, $3, $4, $5, $6, $7)",
        )
        .bind(&new_id)
        .bind(next_no)
        .bind(name)
        .bind(size_gb)
        .bind(&display_size)
        .bind(&image_url)
        .bind(next_sort)
        .execute(pool)
        .await
        .map_err(|e| format!("DB error (insert game): {}", e))?;

        mem_del("games");
        let dto = GameDto {
            id: new_id,
            no: next_no,
            name: name.to_string(),
            size_gb,
            display_size,
            image_url,
        };
        return json_resp(StatusCode::CREATED, serde_json::to_value(&dto).unwrap_or_else(|_| json!({})), None)
            .map_err(|e| e.to_string());
    }

    if method == "PUT" && pathname.starts_with("/api/games/") {
        let raw_id = &pathname["/api/games/".len()..];
        let id = urlencoding::decode(raw_id).map(|s| s.into_owned()).unwrap_or_else(|_| raw_id.to_string());
        let name = body["name"].as_str().unwrap_or("").trim();
        let Some(raw_size) = parse_size(&body["size"]) else {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama game dan ukuran valid wajib diisi." }), None)
                .map_err(|e| e.to_string());
        };
        if name.is_empty() || raw_size.is_nan() || raw_size < 0.0 {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama game dan ukuran valid wajib diisi." }), None)
                .map_err(|e| e.to_string());
        }
        let unit = if body["unit"].as_str() == Some("MB") { "MB" } else { "GB" };
        let size_gb = if unit == "MB" {
            (raw_size / 1024.0 * 10000.0).round() / 10000.0
        } else {
            (raw_size * 10000.0).round() / 10000.0
        };
        let display_size = format!("{} {}", raw_size, unit);

        let update_img = body.get("imageUrl").is_some();
        let new_img: Option<String> = body
            .get("imageUrl")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        if let Some(ref img) = new_img {
            if !is_safe_image_url(img) {
                return json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "error": "URL gambar harus diawali https:// atau /." }),
                    None,
                )
                .map_err(|e| e.to_string());
            }
        }

        let pool = db().await?;
        let updated_row = if update_img {
            pg_query(
                "UPDATE public.games \
                 SET name = $2, size_gb = $3, display_size = $4, image_url = $5, updated_at = now() \
                 WHERE id = $1 \
                 RETURNING id, no, name, size_gb, display_size, image_url",
            )
            .bind(&id)
            .bind(name)
            .bind(size_gb)
            .bind(&display_size)
            .bind(&new_img)
            .fetch_optional(pool)
            .await
            .map_err(|e| format!("DB error (update game): {}", e))?
        } else {
            pg_query(
                "UPDATE public.games \
                 SET name = $2, size_gb = $3, display_size = $4, updated_at = now() \
                 WHERE id = $1 \
                 RETURNING id, no, name, size_gb, display_size, image_url",
            )
            .bind(&id)
            .bind(name)
            .bind(size_gb)
            .bind(&display_size)
            .fetch_optional(pool)
            .await
            .map_err(|e| format!("DB error (update game): {}", e))?
        };

        let Some(r) = updated_row else {
            return json_resp(StatusCode::NOT_FOUND, json!({ "error": "Game tidak ditemukan." }), None)
                .map_err(|e| e.to_string());
        };
        mem_del("games");
        let dto = GameDto {
            id: r.get("id"),
            no: r.get("no"),
            name: r.get("name"),
            size_gb: r.get("size_gb"),
            display_size: r.get("display_size"),
            image_url: r.get("image_url"),
        };
        return json_resp(StatusCode::OK, serde_json::to_value(&dto).unwrap_or_else(|_| json!({})), None)
            .map_err(|e| e.to_string());
    }

    if method == "DELETE" && pathname.starts_with("/api/games/") {
        let raw_id = &pathname["/api/games/".len()..];
        let id = urlencoding::decode(raw_id).map(|s| s.into_owned()).unwrap_or_else(|_| raw_id.to_string());
        let pool = db().await?;
        let res = pg_query("DELETE FROM public.games WHERE id = $1")
            .bind(&id)
            .execute(pool)
            .await
            .map_err(|e| format!("DB error (delete game): {}", e))?;
        if res.rows_affected() == 0 {
            return json_resp(StatusCode::NOT_FOUND, json!({ "error": "Game tidak ditemukan." }), None)
                .map_err(|e| e.to_string());
        }
        mem_del("games");
        return json_resp(StatusCode::OK, json!({ "ok": true }), None).map_err(|e| e.to_string());
    }

    // Single-row PostgreSQL CRUD for Harddisks
    if method == "POST" && pathname == "/api/harddisks" {
        let name = body["name"].as_str().unwrap_or("").trim();
        let Some(cap) = parse_size(&body["capacityGB"]) else {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama harddisk dan ukuran kapasitas (GB) wajib diisi." }), None)
                .map_err(|e| e.to_string());
        };
        if name.is_empty() || cap.is_nan() || cap <= 0.0 {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama harddisk dan ukuran kapasitas (GB) wajib diisi." }), None)
                .map_err(|e| e.to_string());
        }
        let note = body["note"].as_str().unwrap_or("").trim();
        let cap_round = (cap * 100.0).round() / 100.0;
        let new_id = format!("hdd_{}", now_ms());

        let pool = db().await?;
        let max_sort: i64 = sqlx::query_scalar("SELECT COALESCE(MAX(sort_order), 0) FROM public.harddisks")
            .persistent(false)
            .fetch_one(pool)
            .await
            .map_err(|e| format!("DB error (hdd agg): {}", e))?;

        pg_query(
            "INSERT INTO public.harddisks (id, name, capacity_gb, note, sort_order) \
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(&new_id)
        .bind(name)
        .bind(cap_round)
        .bind(note)
        .bind(max_sort + 1)
        .execute(pool)
        .await
        .map_err(|e| format!("DB error (insert hdd): {}", e))?;

        mem_del("harddisks");
        let dto = HarddiskDto {
            id: new_id,
            name: name.to_string(),
            capacity_gb: cap_round,
            note: note.to_string(),
        };
        return json_resp(StatusCode::CREATED, serde_json::to_value(&dto).unwrap_or_else(|_| json!({})), None)
            .map_err(|e| e.to_string());
    }

    if method == "PUT" && pathname.starts_with("/api/harddisks/") {
        let raw_id = &pathname["/api/harddisks/".len()..];
        let id = urlencoding::decode(raw_id).map(|s| s.into_owned()).unwrap_or_else(|_| raw_id.to_string());
        let name = body["name"].as_str().unwrap_or("").trim();
        let Some(cap) = parse_size(&body["capacityGB"]) else {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama harddisk dan ukuran kapasitas (GB) wajib diisi." }), None)
                .map_err(|e| e.to_string());
        };
        if name.is_empty() || cap.is_nan() || cap <= 0.0 {
            return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "Nama harddisk dan ukuran kapasitas (GB) wajib diisi." }), None)
                .map_err(|e| e.to_string());
        }
        let note = body["note"].as_str().unwrap_or("").trim();
        let cap_round = (cap * 100.0).round() / 100.0;

        let pool = db().await?;
        let updated = pg_query(
            "UPDATE public.harddisks \
             SET name = $2, capacity_gb = $3, note = $4, updated_at = now() \
             WHERE id = $1 \
             RETURNING id, name, capacity_gb, note",
        )
        .bind(&id)
        .bind(name)
        .bind(cap_round)
        .bind(note)
        .fetch_optional(pool)
        .await
        .map_err(|e| format!("DB error (update hdd): {}", e))?;

        let Some(r) = updated else {
            return json_resp(StatusCode::NOT_FOUND, json!({ "error": "Harddisk tidak ditemukan." }), None)
                .map_err(|e| e.to_string());
        };
        mem_del("harddisks");
        let dto = HarddiskDto {
            id: r.get("id"),
            name: r.get("name"),
            capacity_gb: r.get("capacity_gb"),
            note: r.get("note"),
        };
        return json_resp(StatusCode::OK, serde_json::to_value(&dto).unwrap_or_else(|_| json!({})), None)
            .map_err(|e| e.to_string());
    }

    if method == "DELETE" && pathname.starts_with("/api/harddisks/") {
        let raw_id = &pathname["/api/harddisks/".len()..];
        let id = urlencoding::decode(raw_id).map(|s| s.into_owned()).unwrap_or_else(|_| raw_id.to_string());
        let pool = db().await?;
        let res = pg_query("DELETE FROM public.harddisks WHERE id = $1")
            .bind(&id)
            .execute(pool)
            .await
            .map_err(|e| format!("DB error (delete hdd): {}", e))?;
        if res.rows_affected() == 0 {
            return json_resp(StatusCode::NOT_FOUND, json!({ "error": "Harddisk tidak ditemukan." }), None)
                .map_err(|e| e.to_string());
        }
        mem_del("harddisks");
        return json_resp(StatusCode::OK, json!({ "ok": true }), None).map_err(|e| e.to_string());
    }

    json_resp(StatusCode::NOT_FOUND, json!({ "error": "Endpoint tidak ditemukan." }), None)
        .map_err(|e| e.to_string())
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    let service = service_fn(handler);
    run(service).await
}
