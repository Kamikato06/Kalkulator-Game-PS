use laravel::http::{Next, Request, Response, middleware};

use crate::services::admin_session;

#[middleware]
pub async fn require_admin(request: Request, next: Next) -> laravel::Result<Response> {
    if admin_session::account(&request).await?.is_none() {
        laravel::abort!(401, "Akses ditolak. Silakan login sebagai Admin.");
    }

    Ok(next.run(request).await)
}
