use laravel::prelude::*;
use serde::Serialize;

use crate::http::handlers::{Done, done_with};
use crate::models::SmtpAccount;

const APP_PASSWORD_LENGTH: usize = 16;

#[laravel::input]
#[validate(anyone)]
#[serde(rename_all = "camelCase")]
pub struct SmtpInput {
    #[validate(required.message("Email Gmail tidak valid."), email.message("Email Gmail tidak valid."))]
    email: String,
    #[validate(required.message("Google App Password harus 16 karakter (tanpa spasi)."))]
    app_password: String,
}

#[derive(Serialize)]
pub struct SmtpStatus {
    configured: bool,
    email: String,
}

pub async fn show() -> laravel::Result<Json<SmtpStatus>> {
    let account = SmtpAccount::current().await?;

    Ok(Json(SmtpStatus {
        configured: account.is_some(),
        email: account.map_or_default(|account| account.email),
    }))
}

pub async fn update(Valid(input): Valid<SmtpInput>) -> laravel::Result<Json<Done>> {
    // Google shows app passwords in groups of four letters.
    let app_password: String = input.app_password.split_whitespace().collect();
    if app_password.len() < APP_PASSWORD_LENGTH {
        laravel::abort!(400, "Google App Password harus 16 karakter (tanpa spasi).");
    }

    SmtpAccount::save_credentials(input.email, app_password).await?;

    Ok(done_with("Pengaturan SMTP Gmail berhasil disimpan."))
}
