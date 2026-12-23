use laravel::testing::prelude::*;

use crate::support::Admin;

const SHARED_CACHE: &str = "public, max-age=0, s-maxage=30, stale-while-revalidate=86400";
const INVALID_GAME: &str = "Nama game dan ukuran valid wajib diisi.";
const INVALID_HARDDISK: &str = "Nama harddisk dan ukuran kapasitas (GB) wajib diisi.";

#[laravel::test]
async fn games_can_be_managed(app: Application) {
    let admin = Admin::set_up(&app).await;

    let first = admin
        .post(
            "/api/games",
            json!({ "name": " Bloodborne ", "size": "512", "unit": "MB" }),
        )
        .await;
    first.assert_created();
    let first: serde_json::Value = first.json();
    assert_eq!(
        first,
        json!({
            "id": first["id"],
            "no": 1,
            "name": "Bloodborne",
            "sizeGB": 0.5,
            "displaySize": "512 MB",
        })
    );

    app.travel(1.second());
    let second: serde_json::Value = admin
        .post(
            "/api/games",
            json!({ "name": "GTA V", "size": 95.5, "unit": "GB", "imageUrl": "https://img.test/gta.jpg" }),
        )
        .await
        .json();
    assert_eq!(second["no"], 2);
    assert_eq!(second["displaySize"], "95.5 GB");

    // The newest game comes first.
    app.get("/api/games?fresh=1")
        .await
        .assert_json(json!([second, first]));

    let path = format!("/api/games/{}", second["id"].as_str().unwrap());
    admin
        .put(&path, json!({ "name": "GTA 5", "size": 100, "unit": "GB" }))
        .await
        .assert_ok()
        .assert_json(json!({
            "id": second["id"],
            "no": 2,
            "name": "GTA 5",
            "sizeGB": 100.0,
            "displaySize": "100 GB",
            "imageUrl": "https://img.test/gta.jpg",
        }));
    admin
        .put(
            &path,
            json!({ "name": "GTA 5", "size": 100, "unit": "GB", "imageUrl": "" }),
        )
        .await
        .assert_ok()
        .assert_json_missing_path("imageUrl");

    admin
        .delete(&path)
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true }));
    admin
        .delete(&path)
        .await
        .assert_status(404)
        .assert_json(json!({ "error": "Game tidak ditemukan." }));
    admin
        .put(&path, json!({ "name": "GTA 5", "size": 100 }))
        .await
        .assert_status(404);
}

#[laravel::test]
async fn games_have_genres(app: Application) {
    let admin = Admin::set_up(&app).await;
    let game: serde_json::Value = admin
        .post(
            "/api/games",
            json!({ "name": "Bloodborne", "size": 30, "genres": [" Action ", "RPG"] }),
        )
        .await
        .assert_created()
        .assert_json_path("genres", json!(["Action", "RPG"]))
        .json();

    // The second request reads the cached copy.
    for _ in 0..2 {
        app.get("/api/games")
            .await
            .assert_json_path("0.genres", json!(["Action", "RPG"]));
    }

    let path = format!("/api/games/{}", game["id"].as_str().unwrap());
    admin
        .put(&path, json!({ "name": "Bloodborne GOTY", "size": 40 }))
        .await
        .assert_ok()
        .assert_json_path("genres", json!(["Action", "RPG"]));
    admin
        .put(
            &path,
            json!({ "name": "Bloodborne", "size": 30, "genres": ["Horror"] }),
        )
        .await
        .assert_ok()
        .assert_json_path("genres", json!(["Horror"]));
    admin
        .put(
            &path,
            json!({ "name": "Bloodborne", "size": 30, "genres": [] }),
        )
        .await
        .assert_ok()
        .assert_json_missing_path("genres");
}

#[laravel::test]
async fn invalid_games_are_rejected(app: Application) {
    let admin = Admin::set_up(&app).await;

    for body in [
        json!({ "size": 1 }),
        json!({ "name": "  ", "size": 1 }),
        json!({ "name": "X" }),
        json!({ "name": "X", "size": "big" }),
        json!({ "name": "X", "size": "NaN" }),
        json!({ "name": "X", "size": -1 }),
    ] {
        admin
            .post("/api/games", &body)
            .await
            .assert_status(400)
            .assert_json(json!({ "error": INVALID_GAME }));
    }
    for url in [
        "http://img.test/x.jpg",
        "//img.test/x.jpg",
        "javascript:alert(1)",
    ] {
        admin
            .post(
                "/api/games",
                json!({ "name": "X", "size": 1, "imageUrl": url }),
            )
            .await
            .assert_status(400)
            .assert_json(json!({ "error": "URL gambar harus diawali https:// atau /." }));
    }
    for (genres, error) in [
        (json!("Action"), "Genre tidak valid."),
        (json!(["Action", " "]), "Genre tidak boleh kosong."),
        (json!(["x".repeat(41)]), "Nama genre maksimal 40 karakter."),
        (json!(vec!["Action"; 11]), "Maksimal 10 genre per game."),
    ] {
        admin
            .post(
                "/api/games",
                json!({ "name": "X", "size": 1, "genres": genres }),
            )
            .await
            .assert_status(400)
            .assert_json(json!({ "error": error }));
    }
}

#[laravel::test]
async fn harddisks_can_be_managed(app: Application) {
    let admin = Admin::set_up(&app).await;

    let created = admin
        .post(
            "/api/harddisks",
            json!({ "name": "1 TB", "capacityGB": "931.456" }),
        )
        .await;
    created.assert_created();
    let created: serde_json::Value = created.json();
    assert_eq!(
        created,
        json!({ "id": created["id"], "name": "1 TB", "capacityGB": 931.46, "note": "" })
    );
    app.get("/api/harddisks")
        .await
        .assert_json(json!([created]));

    let path = format!("/api/harddisks/{}", created["id"].as_str().unwrap());
    admin
        .put(
            &path,
            json!({ "name": "2 TB", "capacityGB": 1863, "note": "Seagate" }),
        )
        .await
        .assert_ok()
        .assert_json_path("note", "Seagate");
    app.get("/api/harddisks")
        .await
        .assert_json_path("0.name", "2 TB");

    for body in [
        json!({ "name": "X" }),
        json!({ "name": "X", "capacityGB": 0 }),
    ] {
        admin
            .put(&path, &body)
            .await
            .assert_status(400)
            .assert_json(json!({ "error": INVALID_HARDDISK }));
    }

    admin.delete(&path).await.assert_ok();
    admin
        .delete(&path)
        .await
        .assert_status(404)
        .assert_json(json!({ "error": "Harddisk tidak ditemukan." }));
}

#[laravel::test]
async fn lists_are_cached_unless_the_request_wants_fresh_data(app: Application) {
    app.get("/api/games")
        .await
        .assert_header("cache-control", SHARED_CACHE);
    app.get("/api/games?fresh=1")
        .await
        .assert_header("cache-control", "private, no-store");

    // Saved outside the API, so the cache doesn't know about it.
    laravel::model::create!(app::models::Harddisk {
        id: "hdd_1",
        name: "500 GB",
        capacity_gb: 465.0,
        note: "",
        sort_order: 1,
    })
    .await
    .unwrap();
    app.get("/api/harddisks?fresh=1").await.assert_json_count(1);
    app::models::Harddisk::destroy(["hdd_1".to_owned()])
        .await
        .unwrap();

    app.get("/api/harddisks").await.assert_json_count(1);
    app.travel(46.seconds());
    app.get("/api/harddisks").await.assert_json_count(0);
}
