use laravel::testing::prelude::*;

use crate::support::{Admin, PASSWORD, from_site, post, session_cookie, set_cookie};

const LOCKED: &str = "Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.";

#[laravel::test]
async fn setup_creates_the_account_once(app: Application) {
    app.get("/api/admin/status")
        .await
        .assert_json(json!({ "initialized": false, "authenticated": false }));

    let response = post(&app, "/api/admin/setup", json!({ "password": PASSWORD })).await;
    response
        .assert_created()
        .assert_json(json!({ "ok": true, "message": "Password admin berhasil dibuat." }));
    let cookie = set_cookie(&response);
    for attribute in [
        "HttpOnly",
        "SameSite=Strict",
        "Secure",
        "Path=/",
        "Max-Age=7200",
    ] {
        assert!(
            cookie.contains(attribute),
            "{attribute} is missing from {cookie}"
        );
    }

    app.get("/api/admin/status")
        .cookie("kazu_admin_session", session_cookie(&response))
        .await
        .assert_json(json!({ "initialized": true, "authenticated": true }));

    post(
        &app,
        "/api/admin/setup",
        json!({ "password": "An0therSecret" }),
    )
    .await
    .assert_status(403)
    .assert_json(json!({ "error": "Admin sudah dikonfigurasi. Silakan login." }));
}

#[laravel::test]
async fn setup_rejects_weak_passwords(app: Application) {
    for (body, message) in [
        (json!({}), "Password minimal 10 karakter."),
        (
            json!({ "password": "Short1" }),
            "Password minimal 10 karakter.",
        ),
        (
            json!({ "password": "alllowercase" }),
            "Password wajib mengandung huruf besar, huruf kecil, dan angka.",
        ),
        (
            json!({ "password": "MyPassword123" }),
            "Password terlalu umum. Gunakan kombinasi yang lebih unik.",
        ),
    ] {
        post(&app, "/api/admin/setup", body)
            .await
            .assert_status(400)
            .assert_json(json!({ "error": message }));
    }
}

#[laravel::test]
async fn login_needs_an_account_and_its_password(app: Application) {
    post(&app, "/api/admin/login", json!({ "password": PASSWORD }))
        .await
        .assert_status(400)
        .assert_json(json!({ "error": "Admin belum di-setup." }));

    Admin::set_up(&app).await;

    post(&app, "/api/admin/login", json!({ "password": "wrong" }))
        .await
        .assert_status(401)
        .assert_json(json!({ "error": "Password admin salah." }));

    let response = post(&app, "/api/admin/login", json!({ "password": PASSWORD })).await;
    response.assert_ok().assert_json(json!({ "ok": true }));
    session_cookie(&response);
}

#[laravel::test]
async fn five_failures_lock_the_address_for_15_minutes(app: Application) {
    Admin::set_up(&app).await;
    let login = async |ip: &'static str, password: &'static str| {
        from_site(app.post("/api/admin/login"))
            .header("x-real-ip", ip)
            .json(json!({ "password": password }))
            .await
    };

    for _ in 0..5 {
        login("203.0.113.7", "wrong").await.assert_status(401);
    }

    login("203.0.113.7", PASSWORD)
        .await
        .assert_status(429)
        .assert_json(json!({ "error": LOCKED }));
    login("203.0.113.8", PASSWORD).await.assert_ok();

    app.travel(16.minutes());
    login("203.0.113.7", PASSWORD).await.assert_ok();
}

#[laravel::test]
async fn twenty_failures_lock_every_address(app: Application) {
    Admin::set_up(&app).await;
    app::services::rate_limiter::clear("rl_global_login")
        .await
        .unwrap();
    for _ in 0..20 {
        app::services::rate_limiter::record_failure("rl_global_login", 20, 15)
            .await
            .unwrap();
    }

    post(&app, "/api/admin/login", json!({ "password": PASSWORD }))
        .await
        .assert_status(429)
        .assert_json(json!({
            "error": "Login sementara dikunci untuk keamanan. Coba lagi dalam 15 menit."
        }));
}

#[laravel::test]
async fn sessions_end_after_two_hours(app: Application) {
    let admin = Admin::set_up(&app).await;

    app.travel(119.minutes());
    admin.get("/api/admin/orders").await.assert_ok();

    app.travel(2.minutes());
    admin.get("/api/admin/orders").await.assert_status(401);
}

#[laravel::test]
async fn forged_sessions_are_rejected(app: Application) {
    let response = post(&app, "/api/admin/setup", json!({ "password": PASSWORD })).await;
    let session = session_cookie(&response);
    let (payload, signature) = session.split_once('.').unwrap();

    for forged in [
        format!("{payload}x.{signature}"),
        format!("{payload}."),
        payload.to_owned(),
        String::new(),
    ] {
        app.get("/api/admin/orders")
            .cookie("kazu_admin_session", forged)
            .await
            .assert_status(401);
    }
}

#[laravel::test]
async fn logging_out_revokes_every_session(app: Application) {
    let admin = Admin::set_up(&app).await;

    let response = admin.post("/api/admin/logout", json!({})).await;
    response.assert_ok().assert_json(json!({ "ok": true }));
    assert!(set_cookie(&response).contains("Max-Age=0"));

    admin.get("/api/admin/orders").await.assert_status(401);
}

#[laravel::test]
async fn changing_the_password_replaces_the_session(app: Application) {
    let admin = Admin::set_up(&app).await;
    let change =
        |current: &str| json!({ "currentPassword": current, "newPassword": "N3wSecret&more" });

    admin
        .post("/api/admin/change-password", change("wrong"))
        .await
        .assert_status(401)
        .assert_json(json!({ "error": "Password saat ini salah." }));

    let response = admin
        .post("/api/admin/change-password", change(PASSWORD))
        .await;
    response.assert_ok().assert_json(json!({
        "ok": true,
        "message": "Password admin berhasil diperbarui & semua sesi lama dicabut."
    }));

    admin.get("/api/admin/orders").await.assert_status(401);
    app.get("/api/admin/orders")
        .cookie("kazu_admin_session", session_cookie(&response))
        .await
        .assert_ok();
    post(
        &app,
        "/api/admin/login",
        json!({ "password": "N3wSecret&more" }),
    )
    .await
    .assert_ok();
}
