use laravel::validation::{Field, RuleError, ValidationRule};
use rand::RngCore;
use scrypt::{Params, scrypt};
use subtle::ConstantTimeEq;

const HASH_BYTES: usize = 64;
const SALT_BYTES: usize = 16;
const MIN_LENGTH: usize = 10;
const COMMON_FRAGMENTS: [&str; 5] = ["password", "12345678", "admin123", "qwerty123", "kazugames"];

/// A hex-encoded scrypt hash and its salt, as the `admin_config` table stores them.
pub struct HashedPassword {
    pub salt: String,
    pub hash: String,
}

pub async fn hash(password: String) -> laravel::Result<HashedPassword> {
    let mut salt = [0; SALT_BYTES];
    rand::thread_rng().fill_bytes(&mut salt);

    let hash = derive(password, salt.to_vec()).await?;

    Ok(HashedPassword {
        salt: hex::encode(salt),
        hash: hex::encode(hash),
    })
}

pub async fn verify(password: String, salt: &str, hash: &str) -> laravel::Result<bool> {
    let expected = hex::decode(hash)?;
    let actual = derive(password, hex::decode(salt)?).await?;

    Ok(actual.ct_eq(&expected).into())
}

/// Scrypt is slow on purpose, so it runs where it can't hold up other requests.
async fn derive(password: String, salt: Vec<u8>) -> laravel::Result<[u8; HASH_BYTES]> {
    tokio::task::spawn_blocking(move || {
        let params = Params::new(14, 8, 1, HASH_BYTES)?;
        let mut hash = [0; HASH_BYTES];
        scrypt(password.as_bytes(), &salt, &params, &mut hash)?;

        Ok(hash)
    })
    .await?
}

/// Validates that a new admin password is hard to guess.
pub struct StrongPassword;

impl ValidationRule for StrongPassword {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        let password = field.value.and_then(|value| value.as_str()).unwrap_or("");

        match weakness(password) {
            Some(message) => Err(field.reject(message)),
            None => Ok(()),
        }
    }
}

fn weakness(password: &str) -> Option<&'static str> {
    if password.chars().count() < MIN_LENGTH {
        return Some("Password minimal 10 karakter.");
    }

    let has = |matches: fn(&char) -> bool| password.chars().any(|c| matches(&c));
    if !(has(char::is_ascii_uppercase)
        && has(char::is_ascii_lowercase)
        && has(char::is_ascii_digit))
    {
        return Some("Password wajib mengandung huruf besar, huruf kecil, dan angka.");
    }

    let lowercase = password.to_lowercase();
    COMMON_FRAGMENTS
        .iter()
        .any(|fragment| lowercase.contains(fragment))
        .then_some("Password terlalu umum. Gunakan kombinasi yang lebih unik.")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn weak_passwords_are_explained() {
        assert_eq!(weakness("Ab1"), Some("Password minimal 10 karakter."));
        assert_eq!(
            weakness("onlylowercase1"),
            Some("Password wajib mengandung huruf besar, huruf kecil, dan angka.")
        );
        assert_eq!(
            weakness("MyKazuGames99"),
            Some("Password terlalu umum. Gunakan kombinasi yang lebih unik.")
        );
        assert_eq!(weakness("Tr0ub4dor&3x"), None);
    }

    /// Computed with Node's `crypto.scryptSync(password, salt, 64)`. Changing the parameters
    /// would lock the admin out.
    #[tokio::test]
    async fn stored_hashes_stay_valid() {
        let salt = "000102030405060708090a0b0c0d0e0f";
        let hash = "d557749e49b4a1782003cebf99bee51a1d53b8f26c93f81f46ab3776fc769a4f9b19eefc68e44930a3882fd6227a838e1dbda99c82d757a8ca934ab0335bcdb5";

        assert!(verify("Tr0ub4dor&3x".into(), salt, hash).await.unwrap());
        assert!(!verify("Tr0ub4dor&3y".into(), salt, hash).await.unwrap());
    }
}
