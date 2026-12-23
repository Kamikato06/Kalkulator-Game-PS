use laravel::http::{Next, Request, Response, middleware};

/// Keeps browsers and CDNs from storing a response, unless its handler says how to cache it.
#[middleware]
pub async fn default_to_no_store(request: Request, next: Next) -> Response {
    let response = next.run(request).await;

    if response.headers().contains_key("cache-control") {
        return response;
    }

    response.with_header("cache-control", "private, no-store")
}
