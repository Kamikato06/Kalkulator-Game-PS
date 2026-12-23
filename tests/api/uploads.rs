use base64::{Engine as _, engine::general_purpose::STANDARD};
use laravel::http::client;
use laravel::testing::prelude::*;

use crate::support::Admin;

fn data_url(format: &str, bytes: &[u8]) -> String {
    format!("data:image/{format};base64,{}", STANDARD.encode(bytes))
}

#[laravel::test]
async fn images_are_stored_in_supabase(app: Application) {
    let admin = Admin::set_up(&app).await;
    let http = client::fake().with("supabase.test/*", json!({}));

    // The largest image that is accepted.
    let image = vec![7; 3_670_016];
    admin
        .post(
            "/api/upload-image",
            json!({ "filename": "../My cover.final.PNG", "dataUrl": data_url("jpeg", &image) }),
        )
        .await
        .assert_created()
        .assert_json_path("ok", true)
        .assert_json_path_where("imageUrl", |url: String| {
            url.starts_with("https://supabase.test/storage/v1/object/public/game-images/upload_")
                && url.ends_with(".jpg")
                && !url.contains(' ')
                && !url.contains("/My")
        });

    http.assert_sent(|request| {
        request
            .url()
            .starts_with("https://supabase.test/storage/v1/object/game-images/upload_")
            && request.has_header("authorization", "Bearer test-anon-key")
            && request.has_header("apikey", "test-anon-key")
            && request.has_header("content-type", "image/jpeg")
            && request.has_header("x-upsert", "true")
            && request.body().len() == image.len()
    });
}

#[laravel::test]
async fn unsafe_images_are_rejected(app: Application) {
    let admin = Admin::set_up(&app).await;
    let http = client::fake();
    let unsupported = "Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP (maks 3MB).";

    for (url, message) in [
        (String::new(), unsupported),
        (data_url("svg+xml", b"<svg/>"), unsupported),
        (
            "data:image/png;base64,???".into(),
            "Data base64 gambar tidak valid.",
        ),
        (
            data_url("png", &vec![0; 3_670_017]),
            "Ukuran gambar maksimal 3.5 MB.",
        ),
    ] {
        admin
            .post("/api/upload-image", json!({ "dataUrl": url }))
            .await
            .assert_status(400)
            .assert_json(json!({ "error": message }));
    }
    http.assert_nothing_sent();
}

#[laravel::test]
async fn storage_failures_are_reported(app: Application) {
    let admin = Admin::set_up(&app).await;
    let _http = client::fake().with("supabase.test/*", 403);

    admin
        .post(
            "/api/upload-image",
            json!({ "dataUrl": data_url("png", b"png") }),
        )
        .await
        .assert_status(500)
        .assert_json(json!({ "error": "Gagal mengunggah gambar ke Supabase Storage." }));
}
