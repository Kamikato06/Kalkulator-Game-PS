use laravel::model::model;
use laravel::time::Timestamp;

#[model]
#[serde(rename_all = "camelCase")]
pub struct Order {
    #[serde(skip)]
    pub id: i64,
    pub order_id: String,
    pub sender_name: String,
    pub sender_phone: String,
    pub harddisk: String,
    pub game_count: f64,
    #[serde(rename = "totalSizeGB")]
    pub total_size_gb: f64,
    pub method: String,
    pub created_at: Timestamp,
}

impl Order {
    /// A new order number, such as `KZ-261223-9F3A`.
    pub fn generate_number() -> String {
        let suffix = rand::random::<u16>();

        format!("KZ-{}-{suffix:04X}", laravel::now().strftime("%y%m%d"))
    }
}
