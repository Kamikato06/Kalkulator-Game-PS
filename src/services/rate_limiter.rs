//! Counts attempts in the `rate_limits` table, because serverless instances share no memory.
//! Each count is a single statement, so concurrent requests can't slip past a limit.

use laravel::db;

const MINUTE_MS: i64 = 60_000;

/// Counts an attempt, and returns whether it's within `max` attempts per window.
pub async fn attempt(key: &str, max: i64, window_minutes: i64) -> laravel::Result<bool> {
    let now = now_ms();
    let window_end = now + window_minutes * MINUTE_MS;

    let count = db::query!(
        "INSERT INTO rate_limits AS current (key, count, reset_at)
         VALUES ({key}, 1, {window_end})
         ON CONFLICT (key) DO UPDATE SET
             count = CASE WHEN current.reset_at <= {now} THEN 1 ELSE current.count + 1 END,
             reset_at = CASE WHEN current.reset_at <= {now} THEN EXCLUDED.reset_at ELSE current.reset_at END,
             updated_at = now()
         RETURNING count"
    )
    .scalar::<i64>()
    .await?;

    Ok(count.is_some_and(|count| count <= max))
}

/// The minutes until `key` is unlocked, if it's locked.
pub async fn locked_minutes(key: &str) -> laravel::Result<Option<i64>> {
    let locked_until = db::query!("SELECT locked_until FROM rate_limits WHERE key = {key}")
        .scalar::<i64>()
        .await?
        .unwrap_or(0);
    let remaining = locked_until - now_ms();

    Ok((remaining > 0).then(|| (remaining + MINUTE_MS - 1) / MINUTE_MS))
}

/// Counts a failure, and locks `key` once there are `max` of them without a [`clear`].
pub async fn record_failure(key: &str, max: i64, lock_minutes: i64) -> laravel::Result<()> {
    let locked_until = now_ms() + lock_minutes * MINUTE_MS;

    db::query!(
        "INSERT INTO rate_limits AS current (key, count) VALUES ({key}, 1)
         ON CONFLICT (key) DO UPDATE SET
             count = current.count + 1,
             locked_until = CASE WHEN current.count + 1 >= {max} THEN {locked_until} ELSE 0 END,
             updated_at = now()"
    )
    .insert()
    .await?;

    Ok(())
}

pub async fn clear(key: &str) -> laravel::Result<()> {
    db::query!("DELETE FROM rate_limits WHERE key = {key}")
        .delete()
        .await?;

    Ok(())
}

fn now_ms() -> i64 {
    laravel::now().timestamp().as_millisecond()
}
