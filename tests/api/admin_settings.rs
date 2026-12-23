use laravel::testing::prelude::*;

use crate::support::Admin;

#[laravel::test]
async fn the_gmail_account_is_saved_without_showing_its_password(app: Application) {
    let admin = Admin::set_up(&app).await;
    admin
        .get("/api/admin/smtp")
        .await
        .assert_json(json!({ "configured": false, "email": "" }));

    for email in ["first@gmail.com", "second@gmail.com"] {
        admin
            .post(
                "/api/admin/smtp",
                json!({ "email": email, "appPassword": "abcd efgh ijkl mnop" }),
            )
            .await
            .assert_ok()
            .assert_json(json!({
                "ok": true,
                "message": "Pengaturan SMTP Gmail berhasil disimpan."
            }));
        admin
            .get("/api/admin/smtp")
            .await
            .assert_json(json!({ "configured": true, "email": email }));
    }

    let account = app::models::SmtpAccount::current().await.unwrap().unwrap();
    assert_eq!(account.app_password, "abcdefghijklmnop");
}

#[laravel::test]
async fn invalid_gmail_accounts_are_rejected(app: Application) {
    let admin = Admin::set_up(&app).await;

    admin
        .post(
            "/api/admin/smtp",
            json!({ "email": "not-an-email", "appPassword": "abcdefghijklmnop" }),
        )
        .await
        .assert_status(400)
        .assert_json(json!({ "error": "Email Gmail tidak valid." }));
    admin
        .post(
            "/api/admin/smtp",
            json!({ "email": "a@gmail.com", "appPassword": "abc d" }),
        )
        .await
        .assert_status(400)
        .assert_json(json!({ "error": "Google App Password harus 16 karakter (tanpa spasi)." }));
}
