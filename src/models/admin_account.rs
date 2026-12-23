use laravel::model::{model, update};
use laravel::time::Timestamp;

use crate::services::password::HashedPassword;

/// The only admin account, stored in a single-row table.
#[model(table = "admin_config")]
pub struct AdminAccount {
    pub id: i16,
    #[serde(skip)]
    pub salt: String,
    #[serde(skip)]
    pub hash: String,
    /// Sessions signed for an older version are no longer valid.
    pub token_version: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl AdminAccount {
    pub const ID: i16 = 1;

    pub async fn current() -> laravel::Result<Option<Self>> {
        Self::find(Self::ID).await
    }

    pub async fn revoke_sessions(&mut self) -> laravel::Result<()> {
        update!(self {
            token_version: self.token_version + 1
        })
        .await?;

        Ok(())
    }

    /// Changes the password and revokes every session.
    pub async fn change_password(&mut self, password: HashedPassword) -> laravel::Result<()> {
        update!(self {
            salt: password.salt,
            hash: password.hash,
            token_version: self.token_version + 1,
        })
        .await?;

        Ok(())
    }
}
