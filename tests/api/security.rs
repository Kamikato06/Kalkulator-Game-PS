use laravel::db;
use laravel::testing::prelude::*;

use crate::support::from_site;

const FORBIDDEN: &str = "Permintaan lintas-origin ditolak (CSRF protection).";

#[laravel::test]
async fn changes_must_come_from_the_site_itself(app: Application) {
    for (header, value) in [
        ("origin", "https://evil.test"),
        ("origin", "null"),
        ("referer", "https://evil.test/kazugame.my.id"),
        ("x-other", "neither header"),
    ] {
        app.post("/api/admin/logout")
            .header("host", "kazugame.my.id")
            .header(header, value)
            .await
            .assert_status(403)
            .assert_json(json!({ "error": FORBIDDEN }));
    }

    app.post("/api/admin/logout")
        .header("host", "kazugame.my.id")
        .header("referer", "https://kazugame.my.id/kalkulator")
        .await
        .assert_ok();
}

#[laravel::test]
async fn admin_endpoints_need_a_session(app: Application) {
    for path in ["/api/admin/orders", "/api/admin/smtp"] {
        app.get(path)
            .await
            .assert_status(401)
            .assert_json(json!({ "error": "Akses ditolak. Silakan login sebagai Admin." }));
    }
    for path in [
        "/api/games",
        "/api/harddisks",
        "/api/upload-image",
        "/api/admin/maintenance",
        "/api/admin/smtp",
        "/api/admin/change-password",
    ] {
        from_site(app.post(path))
            .json(json!({}))
            .await
            .assert_status(401);
    }
    for path in ["/api/games/g_1", "/api/harddisks/hdd_1"] {
        from_site(app.put(path))
            .json(json!({}))
            .await
            .assert_status(401);
        from_site(app.delete(path)).await.assert_status(401);
    }
}

#[laravel::test]
async fn failures_are_json_uncached_and_closed_to_other_origins(app: Application) {
    app.get("/api/unknown")
        .header("origin", "https://evil.test")
        .await
        .assert_status(404)
        .assert_header("cache-control", "private, no-store")
        .assert_header("x-content-type-options", "nosniff")
        .assert_header("x-frame-options", "SAMEORIGIN")
        .assert_header_missing("access-control-allow-origin")
        .assert_json_path_where("error", |message: String| !message.is_empty());

    from_site(app.post("/api/admin/login"))
        .header("content-type", "application/json")
        .body("{not json")
        .await
        .assert_status(400)
        .assert_json_path_where("error", |message: String| !message.is_empty());
}

/// Supabase lets the public read any table that has no row-level security. `refreshed_database`
/// belongs to the test harness, and exists only in test databases.
#[laravel::test]
async fn every_table_has_row_level_security(_app: Application) {
    let unprotected = db::query!(
        "SELECT count(*) FROM pg_tables
         WHERE schemaname = 'public' AND NOT rowsecurity AND tablename <> 'refreshed_database'"
    )
    .scalar::<i64>()
    .await
    .unwrap();

    assert_eq!(unprotected, Some(0));
}
