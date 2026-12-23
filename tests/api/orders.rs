use app::mail::OrderPlaced;
use app::models::{Order, SmtpAccount};
use laravel::http::client;
use laravel::mail;
use laravel::testing::prelude::*;

use crate::support::{Admin, from_site, post};

fn with_recipient() -> Application {
    app::testing::configure()
        .with_env("ORDER_RECIPIENT_EMAIL", "seller@example.com")
        .create()
}

fn order() -> serde_json::Value {
    json!({
        "orderId": "KZ-1",
        "senderName": "Budi",
        "senderPhone": "0812",
        "senderEmail": "budi@example.com",
        "harddisk": "1 TB",
        "gameCount": 2,
        "totalSizeGB": 95.5,
        "subject": "Order\r\nBcc: x@example.com",
        "body": "2 game",
        "gameList": "GTA V, Hades",
        "notes": "",
    })
}

#[laravel::test]
async fn orders_can_be_recorded(app: Application) {
    let admin = Admin::set_up(&app).await;

    let response = post(
        &app,
        "/api/orders",
        json!({ "senderName": "Budi", "senderPhone": "0812" }),
    )
    .await;
    response
        .assert_created()
        .assert_json_path("senderName", "Budi")
        .assert_json_path("harddisk", "-")
        .assert_json_path("gameCount", 0.0)
        .assert_json_path("totalSizeGB", 0.0)
        .assert_json_path("method", "formsubmit")
        .assert_json_missing_path("id")
        .assert_json_path_where("createdAt", |time: String| !time.is_empty())
        .assert_json_path_where("orderId", |id: String| {
            id.starts_with("KZ-") && id.len() == "KZ-261223-9F3A".len()
        });

    admin
        .get("/api/admin/orders")
        .await
        .assert_json(json!([response.json()]));
}

#[laravel::test]
async fn incomplete_orders_are_rejected(app: Application) {
    post(&app, "/api/orders", json!({ "senderName": "Budi" }))
        .await
        .assert_status(400)
        .assert_json(
            json!({ "error": "Nama pemesan dan nomor telepon wajib diisi dengan benar." }),
        );

    let mut too_long = order();
    too_long["body"] = json!("x".repeat(25_001));
    post(&app, "/api/send-order", too_long)
        .await
        .assert_status(400)
        .assert_json(json!({ "error": "Data pesanan tidak valid atau terlalu panjang." }));
}

#[laravel::test]
async fn each_address_may_send_five_orders_in_ten_minutes(app: Application) {
    let send = async |ip: &'static str| {
        from_site(app.post("/api/orders"))
            .header("x-real-ip", ip)
            .json(order())
            .await
    };

    for _ in 0..5 {
        send("203.0.113.7").await.assert_created();
    }
    send("203.0.113.7")
        .await
        .assert_status(429)
        .assert_json(json!({
            "error": "Terlalu banyak pengiriman pesanan. Coba lagi dalam beberapa menit."
        }));
    send("203.0.113.8").await.assert_created();

    app.travel(11.minutes());
    send("203.0.113.7").await.assert_created();
}

#[laravel::test]
async fn orders_are_emailed_through_gmail(app: Application) {
    let mail = mail::fake();
    SmtpAccount::save_credentials("shop@gmail.com".into(), "abcdefghijklmnop".into())
        .await
        .unwrap();

    post(&app, "/api/send-order", order())
        .await
        .assert_ok()
        .assert_json(json!({
            "sent": true, "saved": true, "method": "smtp", "orderId": "KZ-1", "note": null
        }));

    mail.assert_sent_where::<OrderPlaced>(|sent| {
        sent.has_to("shop@gmail.com")
            && sent.subject() == "Order  Bcc: x@example.com"
            && sent.text() == Some("2 game")
            && sent.mailable().reply_to.as_deref() == Some("budi@example.com")
    });
    assert_eq!(Order::query().pluck(Order::method).await.unwrap(), ["smtp"]);
}

#[laravel::test(app = with_recipient)]
async fn orders_are_emailed_through_formsubmit_without_a_gmail_account(app: Application) {
    let http = client::fake().with("formsubmit.co/*", json!({ "success": "true" }));

    post(&app, "/api/send-order", order())
        .await
        .assert_ok()
        .assert_json(json!({
            "sent": true, "saved": true, "method": "formsubmit", "orderId": "KZ-1", "note": null
        }));

    http.assert_sent(|request| {
        let form = request.data();

        request
            .url()
            .starts_with("https://formsubmit.co/ajax/seller")
            && request.has_header("origin", "https://kazugame.my.id")
            && form["Nama_Pemesan"] == "Budi"
            && form["Jumlah_Game"] == "2 game"
            && form["Total_Ukuran"] == "95.50 GB"
            && form["Catatan"] == "-"
            && form["_replyto"] == "budi@example.com"
    });
}

#[laravel::test(app = with_recipient)]
async fn undelivered_orders_are_still_saved(app: Application) {
    let _http = client::fake().with(
        "formsubmit.co/*",
        client::sequence()
            .push(json!({ "success": "false", "message": "Needs activation" }))
            .push(503)
            .push(client::failed_connection()),
    );

    for note in [
        "Needs activation",
        "HTTP 503",
        "formsubmit.co tidak dapat dihubungi.",
    ] {
        post(&app, "/api/send-order", order())
            .await
            .assert_ok()
            .assert_json(json!({
                "sent": false, "saved": true, "method": "saved-only", "orderId": "KZ-1", "note": note
            }));
    }
    assert_eq!(Order::query().count().await.unwrap(), 3);
}

#[laravel::test]
async fn orders_are_only_saved_without_a_recipient(app: Application) {
    post(&app, "/api/send-order", order())
        .await
        .assert_ok()
        .assert_json_path("sent", false)
        .assert_json_path("note", "Email penerima belum dikonfigurasi.");
}
