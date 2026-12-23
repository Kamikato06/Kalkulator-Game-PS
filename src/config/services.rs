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

/// Supabase Storage, which hosts uploaded cover images.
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
