use laravel::prelude::*;

use crate::models::Order;

const LIMIT: u64 = 500;

pub async fn index() -> laravel::Result<Json<Vec<Order>>> {
    let orders = Order::query()
        .latest(Order::created_at)
        .limit(LIMIT)
        .get()
        .await?;

    Ok(Json(orders))
}
