use laravel::db;

/// Whether the public pages are closed for maintenance.
pub async fn is_active() -> laravel::Result<bool> {
    let active = db::query!(
        "SELECT COALESCE((value->>'active')::boolean, false)
         FROM app_settings WHERE key = 'maintenance'"
    )
    .scalar::<bool>()
    .await?;

    Ok(active.unwrap_or(false))
}

pub async fn set_active(active: bool) -> laravel::Result<()> {
    db::query!(
        "INSERT INTO app_settings (key, value, updated_at)
         VALUES ('maintenance', jsonb_build_object('active', {active}::boolean), now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()"
    )
    .insert()
    .await?;

    Ok(())
}
