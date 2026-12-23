use laravel::db::Json;
use laravel::model::model;
use laravel::time::Timestamp;
use serde::Deserialize;

#[model]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Game {
    #[key]
    pub id: String,
    pub no: i64,
    pub name: String,
    #[serde(rename = "sizeGB")]
    pub size_gb: f64,
    pub display_size: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    #[default]
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub genres: Json<Vec<String>>,
    #[serde(skip)]
    pub sort_order: i64,
    #[serde(skip)]
    pub created_at: Timestamp,
    #[serde(skip)]
    pub updated_at: Timestamp,
}

impl Game {
    /// Every game, in the order the catalog shows them.
    pub async fn catalog() -> laravel::Result<Vec<Self>> {
        Self::query()
            .order_by(Self::sort_order)
            .order_by(Self::no)
            .get()
            .await
    }
}
