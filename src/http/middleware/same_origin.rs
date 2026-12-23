use laravel::http::{Method, Next, Request, Response, middleware};

/// Protects the cookie-authenticated API from cross-site request forgery. Laravel's own
/// `PreventRequestForgery` needs a session, which the API doesn't have.
#[middleware]
pub async fn require_same_origin(request: Request, next: Next) -> laravel::Result<Response> {
    let is_read = matches!(
        *request.method(),
        Method::GET | Method::HEAD | Method::OPTIONS
    );

    if !is_read && !is_same_origin(&request) {
        laravel::abort!(403, "Permintaan lintas-origin ditolak (CSRF protection).");
    }

    Ok(next.run(request).await)
}

fn is_same_origin(request: &Request) -> bool {
    let source = request
        .header("origin")
        .or_else(|| request.header("referer"))
        .and_then(url_host);

    match (source, request.header("host")) {
        (Some(source), Some(host)) => source.eq_ignore_ascii_case(host),
        _ => false,
    }
}

/// The host and port of an absolute HTTP URL.
fn url_host(url: &str) -> Option<&str> {
    let rest = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))?;

    rest.split('/').next()
}
