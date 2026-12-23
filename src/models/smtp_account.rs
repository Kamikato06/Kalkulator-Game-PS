use laravel::model::{create, model};
use laravel::time::Timestamp;

/// The Gmail account that sends order emails, stored in a single-row table.
#[model(table = "smtp_config")]
pub struct SmtpAccount {
    pub id: i16,
    pub email: String,
    #[serde(skip)]
    pub app_password: String,
    pub updated_at: Timestamp,
}

impl SmtpAccount {
    const ID: i16 = 1;

    pub async fn current() -> laravel::Result<Option<Self>> {
        Self::find(Self::ID).await
    }

    pub async fn save_credentials(email: String, app_password: String) -> laravel::Result<()> {
        Self::update_or_create(
            Self::id.eq(Self::ID),
            create!(Self {
                email,
                app_password,
                ..
            }),
        )
        .await?;

        Ok(())
    }
}
