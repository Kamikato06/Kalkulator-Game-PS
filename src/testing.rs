use laravel::Application;
use laravel::foundation::ApplicationBuilder;

/// The database the tests copy, unless `TEST_DATABASE_URL` names another one. `DATABASE_URL` is
/// never used, so running the tests can't touch the database in `.env`.
const DEFAULT_DATABASE_URL: &str = "postgres://postgres@127.0.0.1/kazugames_test";

pub fn create() -> Application {
    configure().create()
}

pub fn configure() -> ApplicationBuilder {
    let database_url =
        std::env::var("TEST_DATABASE_URL").unwrap_or_else(|_| DEFAULT_DATABASE_URL.to_owned());

    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("APP_ENV", "testing"),
            ("APP_DEBUG", "false"),
            ("CACHE_STORE", "memory"),
            ("DATABASE_URL", database_url.as_str()),
            ("ADMIN_SESSION_SECRET", "test-session-secret"),
            ("ORDER_RECIPIENT_EMAIL", ""),
            ("SUPABASE_URL", "https://supabase.test"),
            ("SUPABASE_ANON_KEY", "test-anon-key"),
            ("SUPABASE_BUCKET", "game-images"),
        ])
        .refresh_database()
}
