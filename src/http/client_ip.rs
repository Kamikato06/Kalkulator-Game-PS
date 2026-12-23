use laravel::http::Request;

/// Headers that Cloudflare and Vercel set to the visitor's address, most specific first.
const PROXY_HEADERS: [&str; 3] = ["cf-connecting-ip", "x-vercel-forwarded-for", "x-real-ip"];

/// The visitor's IP address, which may only contain characters that are safe in a rate limit key.
pub fn client_ip(request: &Request) -> String {
    PROXY_HEADERS
        .iter()
        .filter_map(|name| request.header(*name)?.split(',').next())
        .map(str::trim)
        .find(|address| !address.is_empty())
        .map_or_else(|| request.ip().to_string(), str::to_owned)
        .chars()
        .take(64)
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') {
                c
            } else {
                '_'
            }
        })
        .collect()
}
