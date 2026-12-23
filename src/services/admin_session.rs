use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use hmac::{Hmac, Mac};
use laravel::cookie::{Cookie, SameSite};
use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use sha2::Sha256;

use crate::config::services::{AdminAuth, configured};
use crate::models::AdminAccount;

pub const COOKIE: &str = "kazu_admin_session";

const LIFETIME_HOURS: i64 = 2;

#[derive(Serialize, Deserialize)]
struct Claims {
    /// When the session ends, in milliseconds since the Unix epoch.
    exp: i64,
    /// The account's `token_version` when the session started.
    ver: i64,
}

/// The cookie that logs the browser in as `account`.
pub fn start(account: &AdminAccount) -> laravel::Result<Cookie> {
    let expires_at = laravel::now().timestamp() + LIFETIME_HOURS.hours();
    let token = sign(
        &Claims {
            exp: expires_at.as_millisecond(),
            ver: account.token_version,
        },
        &secret()?,
    )?;

    Ok(cookie(token).max_age(LIFETIME_HOURS.hours()))
}

/// The cookie to remove when the admin logs out.
pub fn ended() -> Cookie {
    cookie(String::new())
}

/// The account that the request's session cookie belongs to, if the session is still valid.
pub async fn account(request: &Request) -> laravel::Result<Option<AdminAccount>> {
    let Some(token) = request.cookie(COOKIE) else {
        return Ok(None);
    };
    let Some(claims) = verify(&token, &secret()?) else {
        return Ok(None);
    };
    if claims.exp <= laravel::now().timestamp().as_millisecond() {
        return Ok(None);
    }

    let account = AdminAccount::current().await?;

    Ok(account.filter(|account| account.token_version == claims.ver))
}

fn cookie(value: String) -> Cookie {
    Cookie::new(COOKIE, value)
        .path("/")
        .http_only(true)
        .same_site(SameSite::Strict)
        .secure(!laravel::config().app.env.is_local())
}

fn secret() -> laravel::Result<String> {
    let config = laravel::config();
    let config = config.section::<AdminAuth>();

    configured(&config.session_secret, "ADMIN_SESSION_SECRET").map(str::to_owned)
}

fn sign(claims: &Claims, secret: &str) -> laravel::Result<String> {
    let payload = URL_SAFE_NO_PAD.encode(serde_json::to_vec(claims)?);
    let signature = URL_SAFE_NO_PAD.encode(mac(&payload, secret).finalize().into_bytes());

    Ok(format!("{payload}.{signature}"))
}

fn verify(token: &str, secret: &str) -> Option<Claims> {
    let (payload, signature) = token.split_once('.')?;
    let signature = URL_SAFE_NO_PAD.decode(signature).ok()?;

    // Compares in constant time.
    mac(payload, secret).verify_slice(&signature).ok()?;

    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload).ok()?).ok()
}

fn mac(payload: &str, secret: &str) -> Hmac<Sha256> {
    let mut mac =
        Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("HMAC accepts keys of any length");
    mac.update(payload.as_bytes());

    mac
}
