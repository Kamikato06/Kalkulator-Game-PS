//! Caches the public catalog in each instance's memory, in front of the database.

use laravel::cache;
use laravel::prelude::*;
use serde::{Serialize, de::DeserializeOwned};

pub const GAMES: &str = "games";
pub const HARDDISKS: &str = "harddisks";

const SECONDS: i64 = 300;

/// The cached list, or the one `load` returns when there's none or the caller needs it `fresh`.
pub async fn remember<T>(
    key: &str,
    fresh: bool,
    load: impl AsyncFn() -> laravel::Result<Vec<T>>,
) -> laravel::Result<Vec<T>>
where
    T: Serialize + DeserializeOwned,
{
    if !fresh && let Some(items) = cache::get(key).await? {
        return Ok(items);
    }

    let items = load().await?;
    cache::put(key, &items, SECONDS.seconds()).await?;

    Ok(items)
}

pub async fn forget(key: &str) -> laravel::Result<()> {
    cache::forget(key).await?;

    Ok(())
}
