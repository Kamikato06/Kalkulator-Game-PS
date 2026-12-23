use std::time::Duration;

use laravel::model::{FoundOrCreated, create};
use laravel::prelude::*;
use serde::Serialize;

use crate::http::client_ip;
use crate::http::handlers::{done, done_with};
use crate::models::AdminAccount;
use crate::services::password::{self, StrongPassword};
use crate::services::{admin_session, rate_limiter};

const MAX_FAILURES_PER_IP: i64 = 5;
const MAX_FAILURES_IN_TOTAL: i64 = 20;
const LOCK_MINUTES: i64 = 15;
const TOTAL_FAILURES_KEY: &str = "rl_global_login";
/// Slows down guessing within the allowed attempts.
const FAILURE_DELAY: Duration = Duration::from_millis(400);

#[laravel::input]
#[validate(anyone)]
pub struct SetupInput {
    #[validate(required.message("Password minimal 10 karakter."), StrongPassword)]
    password: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct LoginInput {
    #[validate(required.message("Password admin salah."))]
    password: String,
}

#[laravel::input]
#[validate(anyone)]
#[serde(rename_all = "camelCase")]
pub struct ChangePasswordInput {
    #[validate(required.message("Password saat ini salah."))]
    current_password: String,
    #[validate(required.message("Password minimal 10 karakter."), StrongPassword)]
    new_password: String,
}

#[derive(Serialize)]
pub struct AuthStatus {
    initialized: bool,
    authenticated: bool,
}

pub async fn status(request: Request) -> laravel::Result<Json<AuthStatus>> {
    Ok(Json(AuthStatus {
        initialized: AdminAccount::current().await?.is_some(),
        authenticated: admin_session::account(&request).await?.is_some(),
    }))
}

/// Creates the admin account, which is only possible once.
pub async fn setup(Valid(input): Valid<SetupInput>) -> laravel::Result<Response> {
    let password = password::hash(input.password).await?;
    let result = AdminAccount::first_or_create(
        AdminAccount::id.eq(AdminAccount::ID),
        create!(AdminAccount {
            salt: password.salt,
            hash: password.hash,
            token_version: 1,
            ..
        }),
    )
    .found_or_created()
    .await?;

    let FoundOrCreated::Created(account) = result else {
        laravel::abort!(403, "Admin sudah dikonfigurasi. Silakan login.");
    };

    Ok(done_with("Password admin berhasil dibuat.")
        .into_response()
        .with_status(StatusCode::CREATED)
        .with_cookie(admin_session::start(&account)?))
}

pub async fn login(request: Request) -> laravel::Result<Response> {
    let input: LoginInput = request.validate().await?;
    let ip_key = format!("rl_{}", client_ip(&request));

    if let Some(minutes) = rate_limiter::locked_minutes(&ip_key).await? {
        laravel::abort!(
            429,
            "Terlalu banyak percobaan gagal. Coba lagi dalam {minutes} menit."
        );
    }
    if let Some(minutes) = rate_limiter::locked_minutes(TOTAL_FAILURES_KEY).await? {
        laravel::abort!(
            429,
            "Login sementara dikunci untuk keamanan. Coba lagi dalam {minutes} menit."
        );
    }

    let account = AdminAccount::current()
        .await?
        .ok_or_else(|| laravel::abort_with(400, "Admin belum di-setup."))?;

    if !password::verify(input.password, &account.salt, &account.hash).await? {
        rate_limiter::record_failure(&ip_key, MAX_FAILURES_PER_IP, LOCK_MINUTES).await?;
        rate_limiter::record_failure(TOTAL_FAILURES_KEY, MAX_FAILURES_IN_TOTAL, LOCK_MINUTES)
            .await?;
        tokio::time::sleep(FAILURE_DELAY).await;
        laravel::abort!(401, "Password admin salah.");
    }

    rate_limiter::clear(&ip_key).await?;
    rate_limiter::clear(TOTAL_FAILURES_KEY).await?;

    Ok(done()
        .into_response()
        .with_cookie(admin_session::start(&account)?))
}

/// Logs the admin out everywhere.
pub async fn logout(request: Request) -> laravel::Result<Response> {
    if let Some(mut account) = admin_session::account(&request).await? {
        account.revoke_sessions().await?;
    }

    Ok(done()
        .into_response()
        .without_cookie(admin_session::ended()))
}

pub async fn change_password(
    Valid(input): Valid<ChangePasswordInput>,
) -> laravel::Result<Response> {
    let mut account = AdminAccount::find_or_fail(AdminAccount::ID).await?;

    if !password::verify(input.current_password, &account.salt, &account.hash).await? {
        laravel::abort!(401, "Password saat ini salah.");
    }
    account
        .change_password(password::hash(input.new_password).await?)
        .await?;

    Ok(
        done_with("Password admin berhasil diperbarui & semua sesi lama dicabut.")
            .into_response()
            .with_cookie(admin_session::start(&account)?),
    )
}
