use laravel::config::database::{ConnectionConfig, Database};
use laravel::config::{self, Env};
use laravel::prelude::*;

/// Each serverless instance handles few requests at once, so it keeps its pool small.
const MAX_CONNECTIONS: u32 = 3;

#[config::section]
fn database(env: &Env) -> Database {
    let mut database = Database::from_env(env);

    if let Some(url) = env.get::<String>("DATABASE_URL") {
        database.add_connection(
            "postgres",
            ConnectionConfig::new(without_statement_cache(url.trim()))
                .max_connections(env.get("DB_MAX_CONNECTIONS").unwrap_or(MAX_CONNECTIONS))
                .acquire_timeout(10.seconds())
                .idle_timeout(30.seconds()),
        );
    }

    database
}

/// Supabase's transaction pooler (port 6543) doesn't support named prepared statements.
fn without_statement_cache(url: &str) -> String {
    let separator = if url.contains('?') { '&' } else { '?' };

    format!("{url}{separator}statement_cache_capacity=0")
}
