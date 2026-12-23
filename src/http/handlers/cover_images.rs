use laravel::prelude::*;
use serde::Serialize;

use crate::services::cover_search;

const LONG_CACHE: &str = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

#[laravel::query]
pub struct CoverQuery {
    name: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Cover {
    image_url: Option<String>,
}

pub async fn show(Query(query): Query<CoverQuery>) -> Response {
    let Some(name) = query.name else {
        return Json(Cover { image_url: None }).into_response();
    };
    let image_url = cover_search::find(&name).await;

    Json(Cover { image_url })
        .into_response()
        .with_header("cache-control", LONG_CACHE)
}
