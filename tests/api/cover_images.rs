use laravel::http::client;
use laravel::testing::prelude::*;

const STEAM_COVER: &str =
    "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/42/header.jpg";

#[laravel::test]
async fn covers_come_from_the_playstation_store(app: Application) {
    let http = client::fake()
        .with(
            "store.playstation.com/*",
            json!({ "links": [
                { "images": [{ "url": "https://elsewhere.test/1.jpg" }] },
                { "images": [] },
                { "images": [{ "url": "https://image.api.playstation.com/2.jpg" }] },
            ] }),
        )
        .prevent_stray_requests();

    app.get("/api/steam-image?name=God%20of%20War%2F%3F")
        .await
        .assert_ok()
        .assert_header(
            "cache-control",
            "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        )
        .assert_json(json!({ "imageUrl": "https://image.api.playstation.com/2.jpg" }));

    http.assert_sent(|request| request.url().contains("/999/God%20of%20War%2F%3F?"));
}

#[laravel::test]
async fn steam_is_the_fallback(app: Application) {
    let _http = client::fake()
        .with("store.playstation.com/*", client::failed_connection())
        .with(
            "store.steampowered.com/*",
            json!({ "items": [{ "id": 42 }] }),
        );

    app.get("/api/steam-image?name=Hades")
        .await
        .assert_json(json!({ "imageUrl": STEAM_COVER }));
}

#[laravel::test]
async fn unknown_games_have_no_cover(app: Application) {
    let http = client::fake().with("*", json!({}));

    app.get("/api/steam-image?name=Unknown")
        .await
        .assert_json(json!({ "imageUrl": null }));
    http.assert_sent_count(2);

    app.get("/api/steam-image?name=")
        .await
        .assert_header("cache-control", "private, no-store")
        .assert_json(json!({ "imageUrl": null }));
    http.assert_sent_count(2);
}
