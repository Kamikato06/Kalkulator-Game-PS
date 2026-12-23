use laravel::db::Transaction;

/// Every statement in the schema file is safe to repeat, so this also runs on a database that was
/// set up by hand with `database/schema.sql`.
pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(include_str!("../schema.sql")).unprepared().await?;

    Ok(())
}
