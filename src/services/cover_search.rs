//! Finds a game's cover image in the PlayStation Store, or else on Steam.

use laravel::http::client;
use laravel::prelude::*;
use serde::Deserialize;

const PLAYSTATION_URL: &str =
    "https://store.playstation.com/store/api/chihiro/00_09_000/tumbler/US/en/999/{name}";
const PLAYSTATION_IMAGE_HOSTS: [&str; 2] =
    ["vulcan.dl.playstation.net", "image.api.playstation.com"];
const STEAM_URL: &str = "https://store.steampowered.com/api/storesearch/";
const TIMEOUT_SECONDS: i64 = 15;

#[derive(Deserialize)]
struct PlayStationResults {
    #[serde(default)]
    links: Vec<PlayStationProduct>,
}

#[derive(Deserialize)]
struct PlayStationProduct {
    #[serde(default)]
    images: Vec<PlayStationImage>,
}

#[derive(Deserialize)]
struct PlayStationImage {
    url: String,
}

#[derive(Deserialize)]
struct SteamResults {
    #[serde(default)]
    items: Vec<SteamGame>,
}

#[derive(Deserialize)]
struct SteamGame {
    id: u64,
}

/// A cover is only decoration, so a store that doesn't answer counts as having no cover.
pub async fn find(name: &str) -> Option<String> {
    if let Ok(Some(url)) = playstation(name).await {
        return Some(url);
    }

    steam(name).await.ok().flatten()
}

async fn playstation(name: &str) -> laravel::Result<Option<String>> {
    let results: PlayStationResults = client::get(PLAYSTATION_URL)
        .url_parameters([("name", name)])
        .query([("suggested_size", "5"), ("mode", "game")])
        .header("user-agent", "Mozilla/5.0")
        .timeout(TIMEOUT_SECONDS.seconds())
        .await?
        .json()?;

    Ok(results
        .links
        .into_iter()
        .filter_map(|product| product.images.into_iter().next())
        .map(|image| image.url)
        .find(|url| {
            PLAYSTATION_IMAGE_HOSTS
                .iter()
                .any(|host| url.contains(host))
        }))
}

async fn steam(name: &str) -> laravel::Result<Option<String>> {
    let results: SteamResults = client::get(STEAM_URL)
        .query([("term", name), ("l", "english"), ("cc", "US")])
        .header("user-agent", "Mozilla/5.0")
        .timeout(TIMEOUT_SECONDS.seconds())
        .await?
        .json()?;

    Ok(results.items.first().map(|game| {
        format!(
            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/header.jpg",
            game.id
        )
    }))
}
