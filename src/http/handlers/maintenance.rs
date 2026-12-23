use laravel::prelude::*;
use serde::Serialize;

use crate::services::{admin_session, maintenance};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceStatus {
    active: bool,
    /// Whether the visitor is an admin, who may use the site during maintenance.
    admin_bypass: bool,
}

pub async fn show(request: Request) -> laravel::Result<Response> {
    let active = maintenance::is_active().await?;
    let admin_bypass = active && admin_session::account(&request).await?.is_some();

    Ok(Json(MaintenanceStatus {
        active,
        admin_bypass,
    })
    .into_response()
    .with_header(
        "cache-control",
        "private, no-store, no-cache, must-revalidate",
    ))
}
