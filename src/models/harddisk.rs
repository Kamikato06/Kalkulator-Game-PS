use laravel::model::model;
use laravel::time::Timestamp;
use serde::Deserialize;

#[model]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Harddisk {
    #[key]
    pub id: String,
    pub name: String,
    #[serde(rename = "capacityGB")]
    pub capacity_gb: f64,
    pub note: String,
    #[serde(skip)]
    pub sort_order: i64,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

impl Harddisk {
    /// Every harddisk preset, in the order the catalog shows them.
    pub async fn catalog() -> laravel::Result<Vec<Self>> {
        Self::query()
            .order_by(Self::sort_order)
            .order_by(Self::created_at)
            .get()
            .await
    }
}
