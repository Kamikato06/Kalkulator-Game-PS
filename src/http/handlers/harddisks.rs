use laravel::http::Created;
use laravel::model::{create, update};
use laravel::prelude::*;

use super::{Done, Freshness, done};
use crate::models::Harddisk;
use crate::services::catalog_cache;

const NOT_FOUND: &str = "Harddisk tidak ditemukan.";

#[laravel::input]
#[validate(anyone)]
pub struct HarddiskInput {
    #[validate(required.message("Nama harddisk dan ukuran kapasitas (GB) wajib diisi."), invalid = "Nama harddisk dan ukuran kapasitas (GB) wajib diisi.")]
    name: String,
    #[serde(rename = "capacityGB")]
    #[validate(required.message("Nama harddisk dan ukuran kapasitas (GB) wajib diisi."), min_value(0.01).message("Nama harddisk dan ukuran kapasitas (GB) wajib diisi."), invalid = "Nama harddisk dan ukuran kapasitas (GB) wajib diisi.")]
    capacity_gb: f64,
    note: Option<String>,
}

impl HarddiskInput {
    fn rounded_capacity(&self) -> f64 {
        (self.capacity_gb * 100.0).round() / 100.0
    }
}

pub async fn index(Query(freshness): Query<Freshness>) -> laravel::Result<Response> {
    let harddisks = catalog_cache::remember(
        catalog_cache::HARDDISKS,
        freshness.is_fresh(),
        Harddisk::catalog,
    )
    .await?;

    Ok(freshness.respond(harddisks))
}

pub async fn store(Valid(input): Valid<HarddiskInput>) -> laravel::Result<Created<Harddisk>> {
    let last_position = Harddisk::query()
        .max(Harddisk::sort_order)
        .await?
        .unwrap_or(0);

    let harddisk = create!(Harddisk {
        id: format!("hdd_{}", laravel::now().timestamp().as_millisecond()),
        capacity_gb: input.rounded_capacity(),
        name: input.name,
        note: input.note.unwrap_or_default(),
        sort_order: last_position + 1,
    })
    .await?;
    catalog_cache::forget(catalog_cache::HARDDISKS).await?;

    Ok(Created(harddisk))
}

pub async fn update(
    Params(id): Params<String>,
    Valid(input): Valid<HarddiskInput>,
) -> laravel::Result<Json<Harddisk>> {
    let mut harddisk = find(&id).await?;

    update!(harddisk {
        capacity_gb: input.rounded_capacity(),
        name: input.name,
        note: input.note.unwrap_or_default(),
    })
    .await?;
    catalog_cache::forget(catalog_cache::HARDDISKS).await?;

    Ok(Json(harddisk))
}

pub async fn destroy(Params(id): Params<String>) -> laravel::Result<Json<Done>> {
    find(&id).await?.delete().await?;
    catalog_cache::forget(catalog_cache::HARDDISKS).await?;

    Ok(done())
}

async fn find(id: &str) -> laravel::Result<Harddisk> {
    Harddisk::find(id)
        .await?
        .ok_or_else(|| laravel::abort_with(404, NOT_FOUND))
}
