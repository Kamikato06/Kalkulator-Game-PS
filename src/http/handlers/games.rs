use laravel::http::Created;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{Field, RuleError, Sometimes, ValidationRule};
use serde::Deserialize;

use super::{Done, Freshness, done};
use crate::models::Game;
use crate::services::catalog_cache;

const NOT_FOUND: &str = "Game tidak ditemukan.";

#[laravel::input]
#[validate(anyone)]
#[serde(rename_all = "camelCase")]
pub struct GameInput {
    #[validate(required.message("Nama game dan ukuran valid wajib diisi."), invalid = "Nama game dan ukuran valid wajib diisi.")]
    name: String,
    #[validate(required.message("Nama game dan ukuran valid wajib diisi."), min_value(0).message("Nama game dan ukuran valid wajib diisi."), invalid = "Nama game dan ukuran valid wajib diisi.")]
    size: f64,
    #[serde(default)]
    unit: SizeUnit,
    /// Leaving this out keeps the current cover, and `null` or an empty string removes it.
    #[validate(CoverUrl)]
    image_url: Sometimes<Option<String>>,
    /// Leaving this out keeps the current genres.
    #[validate(max_items(10).message("Maksimal 10 genre per game."), each(required.message("Genre tidak boleh kosong."), max_length(40).message("Nama genre maksimal 40 karakter.")), invalid = "Genre tidak valid.")]
    genres: Sometimes<Vec<String>>,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, serde::Serialize, Enum)]
pub enum SizeUnit {
    MB,
    #[default]
    GB,
}

impl GameInput {
    fn size_gb(&self) -> f64 {
        let size_gb = match self.unit {
            SizeUnit::MB => self.size / 1024.0,
            SizeUnit::GB => self.size,
        };

        (size_gb * 10_000.0).round() / 10_000.0
    }

    fn display_size(&self) -> String {
        format!("{} {:?}", self.size, self.unit)
    }
}

pub async fn index(Query(freshness): Query<Freshness>) -> laravel::Result<Response> {
    let games =
        catalog_cache::remember(catalog_cache::GAMES, freshness.is_fresh(), Game::catalog).await?;

    Ok(freshness.respond(games))
}

pub async fn store(Valid(input): Valid<GameInput>) -> laravel::Result<Created<Game>> {
    let last_no = Game::query().max(Game::no).await?.unwrap_or(0);
    let first_position = Game::query().min(Game::sort_order).await?.unwrap_or(0);

    let game = create!(Game {
        id: format!("g_{}", laravel::now().timestamp().as_millisecond()),
        no: last_no + 1,
        size_gb: input.size_gb(),
        display_size: input.display_size(),
        name: input.name,
        image_url: sent_or(input.image_url, None),
        genres: sent_or(input.genres, Vec::new()),
        sort_order: first_position - 1,
    })
    .await?;
    catalog_cache::forget(catalog_cache::GAMES).await?;

    Ok(Created(game))
}

pub async fn update(
    Params(id): Params<String>,
    Valid(input): Valid<GameInput>,
) -> laravel::Result<Json<Game>> {
    let mut game = find(&id).await?;

    update!(game {
        size_gb: input.size_gb(),
        display_size: input.display_size(),
        name: input.name,
        image_url: sent_or(input.image_url, game.image_url.clone()),
        genres: sent_or(input.genres, game.genres.to_vec()),
    })
    .await?;
    catalog_cache::forget(catalog_cache::GAMES).await?;

    Ok(Json(game))
}

pub async fn destroy(Params(id): Params<String>) -> laravel::Result<Json<Done>> {
    find(&id).await?.delete().await?;
    catalog_cache::forget(catalog_cache::GAMES).await?;

    Ok(done())
}

async fn find(id: &str) -> laravel::Result<Game> {
    Game::find(id)
        .await?
        .ok_or_else(|| laravel::abort_with(404, NOT_FOUND))
}

fn sent_or<T>(sent: Sometimes<T>, current: T) -> T {
    match sent {
        Sometimes::Present(value) => value,
        Sometimes::Missing => current,
    }
}

/// Accepts an HTTPS URL, or a path on this site.
struct CoverUrl;

impl ValidationRule for CoverUrl {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        let url = field.value.and_then(|value| value.as_str()).unwrap_or("");
        let is_local_path = url.starts_with('/') && !url.starts_with("//");

        if url.len() <= 1000 && (url.starts_with("https://") || is_local_path) {
            return Ok(());
        }

        Err(field.reject("URL gambar harus diawali https:// atau /."))
    }
}
