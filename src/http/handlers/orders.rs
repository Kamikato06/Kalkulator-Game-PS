use laravel::http::Created;
use laravel::model::create;
use laravel::prelude::*;
use serde::Serialize;

use crate::models::Order;
use crate::services::order_delivery::{self, Delivery, OrderEmail};

#[laravel::input]
#[validate(anyone)]
#[serde(rename_all = "camelCase")]
pub struct StoreOrder {
    order_id: Option<String>,
    #[validate(required.message("Nama pemesan dan nomor telepon wajib diisi dengan benar."), max_length(120).message("Nama pemesan dan nomor telepon wajib diisi dengan benar."))]
    sender_name: String,
    #[validate(required.message("Nama pemesan dan nomor telepon wajib diisi dengan benar."), max_length(40).message("Nama pemesan dan nomor telepon wajib diisi dengan benar."))]
    sender_phone: String,
    harddisk: Option<String>,
    game_count: Option<f64>,
    #[serde(rename = "totalSizeGB")]
    total_size_gb: Option<f64>,
    method: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
#[serde(rename_all = "camelCase")]
pub struct SendOrder {
    order_id: Option<String>,
    #[validate(required.message("Data pesanan tidak valid atau terlalu panjang."), max_length(120).message("Data pesanan tidak valid atau terlalu panjang."))]
    sender_name: String,
    #[validate(required.message("Data pesanan tidak valid atau terlalu panjang."), max_length(40).message("Data pesanan tidak valid atau terlalu panjang."))]
    sender_phone: String,
    #[validate(email.message("Data pesanan tidak valid atau terlalu panjang."))]
    sender_email: Option<String>,
    harddisk: Option<String>,
    game_count: Option<f64>,
    #[serde(rename = "totalSizeGB")]
    total_size_gb: Option<f64>,
    subject: Option<String>,
    #[validate(max_length(25_000).message("Data pesanan tidak valid atau terlalu panjang."))]
    body: Option<String>,
    game_list: Option<String>,
    notes: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SentOrder {
    sent: bool,
    saved: bool,
    method: &'static str,
    order_id: String,
    note: Option<String>,
}

/// Records an order that the browser couldn't send.
pub async fn store(Valid(input): Valid<StoreOrder>) -> laravel::Result<Created<Order>> {
    let order = create!(Order {
        order_id: input.order_id.unwrap_or_else(Order::generate_number),
        sender_name: input.sender_name,
        sender_phone: input.sender_phone,
        harddisk: input.harddisk.unwrap_or_else(|| "-".into()),
        game_count: input.game_count.unwrap_or(0.0),
        total_size_gb: input.total_size_gb.unwrap_or(0.0),
        method: input.method.unwrap_or_else(|| "formsubmit".into()),
    })
    .await?;

    Ok(Created(order))
}

/// Emails an order to the seller, and records it.
pub async fn send(Valid(input): Valid<SendOrder>) -> laravel::Result<Json<SentOrder>> {
    let email = OrderEmail::from(input);
    let (order_id, sender_name, sender_phone, harddisk) = (
        email.order_id.clone(),
        email.sender_name.clone(),
        email.sender_phone.clone(),
        email.harddisk.clone(),
    );
    let (game_count, total_size_gb) = (email.game_count, email.total_size_gb);

    let delivery = order_delivery::deliver(email).await?;

    let order = create!(Order {
        order_id: order_id.as_str(),
        sender_name,
        sender_phone,
        harddisk,
        game_count,
        total_size_gb,
        method: delivery.method(),
    })
    .await;
    let saved = order.is_ok();
    if let Err(error) = order {
        // The seller may already have the email, so the customer shouldn't send it again.
        laravel::report(error);
    }

    Ok(Json(SentOrder {
        sent: !matches!(delivery, Delivery::SavedOnly { .. }),
        saved,
        method: delivery.method(),
        order_id,
        note: match delivery {
            Delivery::SavedOnly { note } => Some(note),
            Delivery::Smtp | Delivery::FormSubmit => None,
        },
    }))
}

impl From<SendOrder> for OrderEmail {
    fn from(input: SendOrder) -> Self {
        let order_id = input.order_id.unwrap_or_else(Order::generate_number);
        let subject = input
            .subject
            .unwrap_or_else(|| format!("[KazuGames] Order #{order_id} - {}", input.sender_name));

        Self {
            order_id,
            sender_name: input.sender_name,
            sender_phone: input.sender_phone,
            sender_email: input.sender_email,
            harddisk: input.harddisk.unwrap_or_else(|| "-".into()),
            game_count: input.game_count.unwrap_or(0.0),
            total_size_gb: input.total_size_gb.unwrap_or(0.0),
            // A line break could add headers to the email.
            subject: subject.replace(['\r', '\n'], " "),
            body: input.body.unwrap_or_default(),
            game_list: input.game_list,
            notes: input.notes,
        }
    }
}
