use laravel::mail::{Address, Mailable, Message};

/// Tells the seller about a new order. The calculator already formats the text.
pub struct OrderPlaced {
    pub from: String,
    pub reply_to: Option<String>,
    pub subject: String,
    pub body: String,
}

impl Mailable for OrderPlaced {
    fn build(&self) -> laravel::Result<Message> {
        let message = Message::new()
            .from(Address::new(self.from.as_str()).with_name("KazuGames Order"))
            .subject(self.subject.as_str())
            .text(self.body.as_str());

        Ok(match &self.reply_to {
            Some(reply_to) => message.reply_to(reply_to.as_str()),
            None => message,
        })
    }
}
