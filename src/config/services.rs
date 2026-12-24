use laravel::config::Section;

/// Signs the admin's session cookie.
#[derive(Clone, Section)]
pub struct AdminAuth {
    #[env("ADMIN_SESSION_SECRET")]
    pub session_secret: Option<String>,
}

/// Where new orders are emailed.
#[derive(Clone, Section)]
pub struct Orders {
    #[env("ORDER_RECIPIENT_EMAIL")]
    pub recipient_email: Option<String>,
}

/// Cloudflare R2 media worker, which hosts cover images with zero egress fees.
#[derive(Clone, Section)]
pub struct MediaStorage {
    #[env("MEDIA_UPLOAD_URL")]
    pub upload_url: Option<String>,

    #[env("MEDIA_UPLOAD_SECRET")]
    pub upload_secret: Option<String>,

    #[env("MEDIA_PUBLIC_BASE", default = "/media")]
    pub public_base: String,
}

/// Supabase Storage fallback for cover images when Cloudflare R2 is not configured.
#[derive(Clone, Section)]
pub struct Supabase {
    #[env("SUPABASE_URL")]
    pub url: Option<String>,

    #[env("SUPABASE_ANON_KEY")]
    pub anon_key: Option<String>,

    #[env("SUPABASE_BUCKET", default = "game-images")]
    pub bucket: String,
}

/// An optional setting that the current request can't do without.
pub fn configured<'a>(value: &'a Option<String>, variable: &str) -> laravel::Result<&'a str> {
    value.as_deref().ok_or_else(|| {
        laravel::abort_with(
            500,
            format!("{variable} belum dikonfigurasi di environment."),
        )
    })
}
