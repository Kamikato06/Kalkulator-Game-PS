use std::time::Duration;

use laravel::mail::{Email, SentMessage, Transport};
use lettre::message::Mailbox;
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

use crate::models::SmtpAccount;

/// The name of the mailer that uses [`GmailTransport`].
pub const MAILER: &str = "gmail";

const HOST: &str = "smtp.gmail.com";
const TIMEOUT: Duration = Duration::from_secs(15);

/// Sends plain-text email through the Gmail account that the admin panel configures.
pub struct GmailTransport;

impl Transport for GmailTransport {
    async fn send(&self, email: &Email) -> laravel::Result<SentMessage> {
        let account = SmtpAccount::current()
            .await?
            .ok_or_else(|| laravel::Error::msg("no Gmail account is configured"))?;
        let message = message(email)?;

        let response = AsyncSmtpTransport::<Tokio1Executor>::relay(HOST)?
            .credentials(Credentials::new(account.email, account.app_password))
            .timeout(Some(TIMEOUT))
            .build()
            .send(message)
            .await?;

        Ok(SentMessage::new(response.message().collect::<String>()))
    }
}

fn message(email: &Email) -> laravel::Result<Message> {
    let mut builder = Message::builder()
        .from(mailbox(email.from())?)
        .subject(email.subject());
    for address in email.to() {
        builder = builder.to(mailbox(address)?);
    }
    for address in email.reply_to() {
        builder = builder.reply_to(mailbox(address)?);
    }

    Ok(builder.body(email.text().unwrap_or_default().to_owned())?)
}

fn mailbox(address: &laravel::mail::Address) -> laravel::Result<Mailbox> {
    Ok(Mailbox::new(
        address.name().map(str::to_owned),
        address.email().parse()?,
    ))
}
