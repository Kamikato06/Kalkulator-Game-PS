use laravel::prelude::*;
use serde::Serialize;

use crate::services::maintenance;

#[laravel::input]
#[validate(anyone)]
pub struct MaintenanceInput {
    #[serde(default)]
    active: bool,
}

#[derive(Serialize)]
pub struct MaintenanceUpdated {
    ok: bool,
    active: bool,
}

pub async fn update(
    Valid(input): Valid<MaintenanceInput>,
) -> laravel::Result<Json<MaintenanceUpdated>> {
    maintenance::set_active(input.active).await?;

    Ok(Json(MaintenanceUpdated {
        ok: true,
        active: input.active,
    }))
}
