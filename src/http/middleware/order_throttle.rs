use laravel::http::{Next, Request, Response, middleware};

use crate::http::client_ip;
use crate::services::rate_limiter;

const MAX_ORDERS: i64 = 5;
const WINDOW_MINUTES: i64 = 10;

/// The order endpoints, which are limited separately.
#[derive(Clone, Copy)]
pub enum OrderLimit {
    Save,
    Send,
}

#[middleware]
pub async fn throttle_orders(
    request: Request,
    next: Next,
    limit: OrderLimit,
) -> laravel::Result<Response> {
    let (prefix, message) = match limit {
        OrderLimit::Save => (
            "rl_ord",
            "Terlalu banyak pengiriman pesanan. Coba lagi dalam beberapa menit.",
        ),
        OrderLimit::Send => (
            "rl_smtp",
            "Terlalu banyak percobaan pengiriman order. Tunggu beberapa menit.",
        ),
    };
    let key = format!("{prefix}_{}", client_ip(&request));

    if !rate_limiter::attempt(&key, MAX_ORDERS, WINDOW_MINUTES).await? {
        laravel::abort!(429, "{message}");
    }

    Ok(next.run(request).await)
}
