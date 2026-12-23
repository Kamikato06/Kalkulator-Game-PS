use laravel::http::Created;
use laravel::prelude::*;
use serde::Serialize;

use crate::services::image_storage::{self, Image};

#[laravel::input]
#[validate(anyone)]
#[serde(rename_all = "camelCase")]
pub struct UploadInput {
    filename: Option<String>,
    #[validate(required.message("Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP (maks 3MB)."))]
    data_url: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Uploaded {
    ok: bool,
    image_url: String,
}

pub async fn store(Valid(input): Valid<UploadInput>) -> laravel::Result<Created<Uploaded>> {
    let filename = input.filename.as_deref().unwrap_or("game-cover");
    let image = Image::from_data_url(filename, &input.data_url)?;
    let image_url = image_storage::store(image).await?;

    Ok(Created(Uploaded {
        ok: true,
        image_url,
    }))
}
