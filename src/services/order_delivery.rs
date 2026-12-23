//! Emails an order to the seller: through Gmail when the admin has configured an account,
//! or else through formsubmit.co.

use laravel::http::client;
use laravel::mail;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::config::services::Orders;
use crate::mail::{OrderPlaced, gmail};
use crate::models::SmtpAccount;

/// formsubmit.co only accepts submissions that name the site they come from.
const SITE_ORIGIN: &str = "https://kazugame.my.id";
const TIMEOUT_SECONDS: i64 = 15;

pub struct OrderEmail {
    pub order_id: String,
    pub sender_name: String,
    pub sender_phone: String,
    pub sender_email: Option<String>,
    pub harddisk: String,
    pub game_count: f64,
    pub total_size_gb: f64,
    pub subject: String,
    pub body: String,
    pub game_list: Option<String>,
    pub notes: Option<String>,
}

pub enum Delivery {
    Smtp,
    FormSubmit,
    /// The order wasn't emailed, for the reason in `note`.
    SavedOnly {
        note: String,
    },
}

impl Delivery {
    pub fn method(&self) -> &'static str {
        match self {
            Self::Smtp => "smtp",
            Self::FormSubmit => "formsubmit",
            Self::SavedOnly { .. } => "saved-only",
        }
    }
}

pub async fn deliver(order: OrderEmail) -> laravel::Result<Delivery> {
    let recipient = laravel::config()
        .section::<Orders>()
        .recipient_email
        .clone();

    if let Some(account) = SmtpAccount::current().await? {
        let recipient = recipient.unwrap_or_else(|| account.email.clone());
        send_with_gmail(order, account, &recipient).await?;

        return Ok(Delivery::Smtp);
    }

    match recipient {
        Some(recipient) => Ok(submit_form(&order, &recipient)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "formsubmit.co didn't accept an order");

                Delivery::SavedOnly {
                    note: "formsubmit.co tidak dapat dihubungi.".into(),
                }
            })),
        None => Ok(Delivery::SavedOnly {
            note: "Email penerima belum dikonfigurasi.".into(),
        }),
    }
}

async fn send_with_gmail(
    order: OrderEmail,
    account: SmtpAccount,
    recipient: &str,
) -> laravel::Result<()> {
    let sent = mail::mailer(gmail::MAILER)
        .to(recipient)
        .send(OrderPlaced {
            from: account.email,
            reply_to: order.sender_email,
            subject: order.subject,
            body: order.body,
        })
        .await;

    if let Err(error) = sent {
        tracing::error!(%error, "Gmail didn't accept an order email");
        laravel::abort!(500, "SMTP Error: email pesanan gagal dikirim.");
    }

    Ok(())
}

async fn submit_form(order: &OrderEmail, recipient: &str) -> laravel::Result<Delivery> {
    let mut form = json!({
        "_subject": order.subject,
        "_template": "table",
        "_captcha": "false",
        "ID_Order": order.order_id,
        "Nama_Pemesan": order.sender_name,
        "Nomor_Telepon": order.sender_phone,
        "Email_Pengirim": order.sender_email.as_deref().unwrap_or("-"),
        "Harddisk_External": order.harddisk,
        "Jumlah_Game": format!("{} game", order.game_count),
        "Total_Ukuran": format!("{:.2} GB", order.total_size_gb),
        "Daftar_Game": order.game_list.as_ref().unwrap_or(&order.body),
        "Catatan": order.notes.as_deref().unwrap_or("-"),
    });
    if let Some(email) = &order.sender_email {
        form["_replyto"] = json!(email);
    }

    let response = client::post("https://formsubmit.co/ajax/{recipient}")
        .url_parameters([("recipient", recipient)])
        .header("accept", "application/json")
        .header("origin", SITE_ORIGIN)
        .header("referer", format!("{SITE_ORIGIN}/kalkulator"))
        .timeout(TIMEOUT_SECONDS.seconds())
        .json(form)
        .await?;
    if !response.successful() {
        return Ok(Delivery::SavedOnly {
            note: format!("HTTP {}", response.status().as_u16()),
        });
    }

    // `success` is a string or a boolean, depending on the outcome.
    let result: Value = response.json().unwrap_or_default();
    if result["success"] == json!("false") || result["success"] == json!(false) {
        let note = result["message"]
            .as_str()
            .unwrap_or("formsubmit.co menolak pesanan.");

        return Ok(Delivery::SavedOnly {
            note: note.to_owned(),
        });
    }

    Ok(Delivery::FormSubmit)
}
