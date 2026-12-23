use laravel::testing::prelude::*;

use crate::support::Admin;

#[laravel::test]
async fn admins_bypass_maintenance(app: Application) {
    let admin = Admin::set_up(&app).await;
    admin
        .get("/api/maintenance")
        .await
        .assert_header(
            "cache-control",
            "private, no-store, no-cache, must-revalidate",
        )
        .assert_json(json!({ "active": false, "adminBypass": false }));

    admin
        .post("/api/admin/maintenance", json!({ "active": true }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true, "active": true }));
    app.get("/api/maintenance")
        .await
        .assert_json(json!({ "active": true, "adminBypass": false }));
    admin
        .get("/api/maintenance")
        .await
        .assert_json(json!({ "active": true, "adminBypass": true }));

    admin
        .post("/api/admin/maintenance", json!({ "active": false }))
        .await;
    app.get("/api/maintenance")
        .await
        .assert_json(json!({ "active": false, "adminBypass": false }));
}
