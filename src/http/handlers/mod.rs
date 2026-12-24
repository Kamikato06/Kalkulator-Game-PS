pub mod admin;
pub mod cover_images;
pub mod games;
pub mod harddisks;
pub mod maintenance;
pub mod orders;
pub mod uploads;

use laravel::prelude::*;
use serde::Serialize;

const SHARED_CACHE: &str = "public, max-age=60, s-maxage=300, stale-while-revalidate=86400";

/// `?fresh=1` skips every cache, so the admin panel always shows what it just saved.
#[laravel::query]
pub struct Freshness {
    fresh: Option<String>,
}

impl Freshness {
    fn is_fresh(&self) -> bool {
        self.fresh.as_deref() == Some("1")
    }

    /// A catalog list, which the CDN may keep for a moment unless the request wants fresh data.
    fn respond(&self, items: impl Serialize) -> Response {
        let response = Json(items).into_response();

        if self.is_fresh() {
            response
        } else {
            response.with_header("cache-control", SHARED_CACHE)
        }
    }
}

/// The `{ "ok": true }` response of an action that has nothing else to return.
#[derive(Serialize)]
pub struct Done {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<&'static str>,
}

fn done() -> Json<Done> {
    Json(Done {
        ok: true,
        message: None,
    })
}

fn done_with(message: &'static str) -> Json<Done> {
    Json(Done {
        ok: true,
        message: Some(message),
    })
}
