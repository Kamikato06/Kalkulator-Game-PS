use std::path::Path;

use base64::{Engine as _, engine::general_purpose::STANDARD};
use laravel::errors::Status;
use laravel::http::client;

use crate::config::services::{MediaStorage, Supabase, configured};

const MAX_BYTES: usize = 3_670_016;
const MAX_STEM_LENGTH: usize = 60;

/// An uploaded image that is safe to store.
#[derive(Debug)]
pub struct Image {
    name: String,
    content_type: &'static str,
    bytes: Vec<u8>,
}

#[derive(Debug, thiserror::Error, Status)]
#[status(400)]
pub enum InvalidImage {
    #[error("Format gambar tidak valid. Gunakan PNG, JPG, atau WEBP (maks 3MB).")]
    UnsupportedFormat,
    #[error("Data base64 gambar tidak valid.")]
    MalformedBase64,
    #[error("Ukuran gambar maksimal 3.5 MB.")]
    TooLarge,
}

impl Image {
    /// Reads a `data:image/...;base64,...` URL.
    pub fn from_data_url(filename: &str, data_url: &str) -> Result<Self, InvalidImage> {
        let (format, data) = data_url
            .strip_prefix("data:image/")
            .and_then(|rest| rest.split_once(";base64,"))
            .ok_or(InvalidImage::UnsupportedFormat)?;
        let (extension, content_type) = match format.to_ascii_lowercase().as_str() {
            "png" => ("png", "image/png"),
            "jpg" | "jpeg" => ("jpg", "image/jpeg"),
            "webp" => ("webp", "image/webp"),
            _ => return Err(InvalidImage::UnsupportedFormat),
        };
        let bytes = STANDARD
            .decode(data)
            .map_err(|_| InvalidImage::MalformedBase64)?;
        if bytes.len() > MAX_BYTES {
            return Err(InvalidImage::TooLarge);
        }

        let uploaded_at = laravel::now().timestamp().as_millisecond();

        Ok(Self {
            name: format!("upload_{uploaded_at}_{}.{extension}", safe_stem(filename)),
            content_type,
            bytes,
        })
    }
}

/// Uploads the image to Cloudflare R2 (when configured) or Supabase Storage, and returns its public URL.
pub async fn store(image: Image) -> laravel::Result<String> {
    let config = laravel::config();
    let media = config.section::<MediaStorage>();
    if let (Some(upload_url), Some(secret)) = (
        media.upload_url.as_deref().map(str::trim).filter(|s| !s.is_empty()),
        media.upload_secret.as_deref().map(str::trim).filter(|s| !s.is_empty()),
    ) {
        let base = upload_url.trim_end_matches('/');
        let name = &image.name;
        let response = client::post(format!("{base}/{name}"))
            .token(secret)
            .body(image.bytes, image.content_type)
            .await?;
        if !response.successful() {
            tracing::error!(status = %response.status(), "Cloudflare R2 media worker rejected an image");
            laravel::abort!(500, "Gagal mengunggah gambar ke Cloudflare R2.");
        }

        let public_base = media.public_base.trim_end_matches('/');
        return Ok(format!("{public_base}/{name}"));
    }

    let config = config.section::<Supabase>();
    let base_url = configured(&config.url, "SUPABASE_URL")?.trim_end_matches('/');
    let key = configured(&config.anon_key, "SUPABASE_ANON_KEY")?;
    let (bucket, name) = (&config.bucket, &image.name);

    let response = client::post(format!("{base_url}/storage/v1/object/{bucket}/{name}"))
        .token(key)
        .header("apikey", key)
        .header("cache-control", "31536000")
        .header("x-upsert", "true")
        .body(image.bytes, image.content_type)
        .await?;
    if !response.successful() {
        tracing::error!(status = %response.status(), "Supabase Storage rejected an image");
        laravel::abort!(500, "Gagal mengunggah gambar ke Supabase Storage.");
    }

    Ok(format!(
        "{base_url}/storage/v1/object/public/{bucket}/{name}"
    ))
}

fn safe_stem(filename: &str) -> String {
    let safe: String = filename
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let stem = Path::new(&safe)
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("cover");

    stem.chars().take(MAX_STEM_LENGTH).collect()
}
